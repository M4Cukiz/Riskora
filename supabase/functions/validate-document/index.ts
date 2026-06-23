// Supabase Edge Function: validate-document
// Validates supplier evidence documents using OpenAI GPT-4o-mini
//
// Input:  { fileBase64, fileName, fileType, questionText, expectedDescription }
// Output: { is_relevant, confidence, reason_fr, detected_type }

import * as pdfjsLib from 'https://esm.sh/pdfjs-dist@4.3.136/legacy/build/pdf.mjs?external=canvas';
import { createClient } from 'npm:@supabase/supabase-js@2';

const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const ALLOWED_ORIGINS = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    ...(Deno.env.get('ALLOWED_ORIGINS') || '').split(',').map((o) => o.trim()).filter(Boolean),
];
const REQUEST_LOG = new Map<string, number[]>();

const supabaseAdmin = SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
    : null;

function getCorsHeaders(req: Request) {
    const origin = req.headers.get('origin');
    const allowOrigin = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

function jsonResponse(req: Request, status: number, body: unknown) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
}

function checkRateLimit(key: string, maxRequests: number, windowMs: number) {
    const now = Date.now();
    const existing = REQUEST_LOG.get(key) || [];
    const recent = existing.filter((t) => now - t < windowMs);
    if (recent.length >= maxRequests) {
        REQUEST_LOG.set(key, recent);
        return false;
    }
    recent.push(now);
    REQUEST_LOG.set(key, recent);
    return true;
}

async function getRequestUser(req: Request) {
    if (!supabaseAdmin) return null;
    const authHeader = req.headers.get('authorization') || '';
    if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
    const jwt = authHeader.slice(7).trim();
    if (!jwt) return null;
    const { data, error } = await supabaseAdmin.auth.getUser(jwt);
    if (error || !data?.user) return null;
    return data.user;
}

async function canUseQuestionnaireToken(questionnaireToken: string): Promise<boolean> {
    if (!supabaseAdmin) return false;
    const { data, error } = await supabaseAdmin
        .from('questionnaire_responses')
        .select('id, status, expires_at')
        .eq('token', questionnaireToken)
        .maybeSingle();

    if (error || !data) return false;
    if (data.status === 'completed') return false;
    if (data.expires_at && new Date(data.expires_at) < new Date()) return false;
    return true;
}

Deno.serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    try {
        if (!supabaseAdmin) {
            return jsonResponse(req, 500, { error: 'Function misconfigured' });
        }

        if (req.method !== 'POST') {
            return jsonResponse(req, 405, { error: 'Method not allowed' });
        }

        const { fileBase64, fileName, fileType, questionText, expectedDescription, questionnaireToken } = await req.json();

        const user = await getRequestUser(req);
        let accessKey = 'anonymous';

        if (user) {
            accessKey = `user:${user.id}`;
        } else {
            if (typeof questionnaireToken !== 'string' || questionnaireToken.trim().length < 16) {
                return jsonResponse(req, 403, { error: 'Forbidden' });
            }
            const tokenAllowed = await canUseQuestionnaireToken(questionnaireToken.trim());
            if (!tokenAllowed) {
                return jsonResponse(req, 403, { error: 'Forbidden' });
            }
            accessKey = `token:${questionnaireToken.slice(0, 16)}`;
        }

        if (!checkRateLimit(`validate-document:${accessKey}`, 20, 60_000)) {
            return jsonResponse(req, 429, { error: 'Too many requests' });
        }

        if (!fileName || !expectedDescription) {
            return jsonResponse(req, 400, {
                error: 'Missing required fields: fileName, expectedDescription',
            });
        }

        if (typeof fileBase64 === 'string' && fileBase64.length > 7_000_000) {
            return jsonResponse(req, 413, { error: 'Payload too large' });
        }

        // If no OpenAI key, fall back to filename heuristic only
        if (!OPENAI_API_KEY) {
            console.warn('OPENAI_API_KEY not set; falling back to basic validation');
            const basicResult = basicFilenameCheck(fileName, expectedDescription);
            return jsonResponse(req, 200, basicResult);
        }

        let documentTextContext = 'Contenu non disponible ou illisible.';
        try {
            if (fileType?.includes('pdf') && fileBase64) {
                documentTextContext = await extractTextFromPdf(fileBase64);
                // Send up to 2000 chars of actual PDF text
                documentTextContext = `Contenu extrait (${documentTextContext.length} chars): ${documentTextContext.slice(0, 2000)}`;
            } else if (fileBase64 && fileType?.includes('text')) {
                // If it's a raw text file, we can decode base64
                const decoded = atob(fileBase64);
                documentTextContext = `Contenu texte: ${decoded.slice(0, 2000)}`;
            } else if (fileBase64) {
                // Not a PDF or text, maybe an image, just send a small snippet of base64 to prove it's there
                documentTextContext = `[Type ${fileType}] Début du contenu (base64): ${fileBase64.slice(0, 100)}`;
            }
        } catch (e) {
            console.error('Failed to extract text:', e);
            documentTextContext = 'Erreur lors de l\'extraction du texte du document.';
        }

        // Build the prompt
        const systemPrompt = `You are a TPRM (Third-Party Risk Management) document auditor for a French company.
Your job is to determine whether an uploaded file is a relevant and valid piece of evidence for a specific questionnaire question.

You MUST reply with a JSON object (no markdown, no code fences) containing:
- "is_relevant": boolean — true if the document appears to match the expected evidence
- "confidence": number 0-100 — how confident you are
- "reason_fr": string — a short explanation in French (1-2 sentences max)
- "detected_type": string — what you think the document actually is (in French)

CRITICAL INSTRUCTION: Read the extracted text snippet carefully. Even if the filename matches perfectly, if the extracted text clearly belongs to a completely different type of document (e.g. it is a student report, a blank page, or a random email), you MUST mark it as is_relevant: false and explain why in reason_fr.`;

        const userPrompt = `Question posée au fournisseur: "${questionText || 'N/A'}"
Justificatif attendu: "${expectedDescription}"
Fichier uploadé: "${fileName}" (type: ${fileType || 'unknown'})
${documentTextContext}

Analysez si le CONTENU de ce fichier correspond bien au justificatif attendu.`;

        // Call OpenAI
        const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${ OPENAI_API_KEY } `,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt },
                ],
                temperature: 0.2,
                max_tokens: 300,
                response_format: { type: 'json_object' },
            }),
        });

        if (!openaiResponse.ok) {
            const errText = await openaiResponse.text();
            console.error('OpenAI API error:', openaiResponse.status, errText);
            // Graceful fallback
            return jsonResponse(req, 200, basicFilenameCheck(fileName, expectedDescription));
        }

        const openaiData = await openaiResponse.json();
        const content = openaiData.choices?.[0]?.message?.content;

        if (!content) {
            return jsonResponse(req, 200, basicFilenameCheck(fileName, expectedDescription));
        }

        // Parse the JSON response from GPT
        const parsed = JSON.parse(content);
        return jsonResponse(req, 200, {
            is_relevant: parsed.is_relevant ?? true,
            confidence: Math.min(100, Math.max(0, parsed.confidence ?? 50)),
            reason_fr: parsed.reason_fr ?? 'Analyse effectuée.',
            detected_type: parsed.detected_type ?? 'Document',
        });

    } catch (err) {
        console.error('validate-document error:', err);
        return jsonResponse(req, 200, {
            is_relevant: true,
            confidence: 30,
            reason_fr: 'Erreur lors de la vérification automatique. Le document sera revu manuellement.',
            detected_type: 'Inconnu',
        });
    }
});

/**
 * Basic fallback: check filename keywords against expected description.
 */
function basicFilenameCheck(
    fileName: string,
    expectedDescription: string,
): { is_relevant: boolean; confidence: number; reason_fr: string; detected_type: string } {
    const normalize = (s: string) =>
        s.toLowerCase()
            .replace(/[_\-\.]/g, ' ')
            .replace(/[^a-zà-ÿ0-9\s]/g, '')
            .split(/\s+/)
            .filter((w: string) => w.length > 2);

    const fileWords = new Set(normalize(fileName));
    const descWords = normalize(expectedDescription);

    let matches = 0;
    for (const word of descWords) {
        if (fileWords.has(word)) matches++;
    }

    const score = descWords.length > 0 ? matches / descWords.length : 0;

    if (score > 0.3) {
        return {
            is_relevant: true,
            confidence: Math.round(50 + score * 50),
            reason_fr: 'Le nom du fichier correspond au justificatif attendu.',
            detected_type: 'Document (analyse basique)',
        };
    }

    return {
        is_relevant: true,  // Give benefit of the doubt
        confidence: 30,
        reason_fr: 'Impossible de vérifier automatiquement le contenu. Le document sera revu par le consultant.',
        detected_type: 'Document non vérifié',
    };
}

/**
 * Extracts text from a base64 encoded PDF using pdf.js
 */
async function extractTextFromPdf(base64Data: string): Promise<string> {
    try {
        const binaryString = atob(base64Data);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }

        // We use pdf.js standard worker-free approach for Node/Deno
        const loadingTask = pdfjsLib.getDocument({ data: bytes, standardFontDataUrl: '' });
        const pdf = await loadingTask.promise;
        
        // Extract from first 5 pages max to save time/tokens
        const numPages = Math.min(pdf.numPages, 5);
        let fullText = '';
        
        for (let i = 1; i <= numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map((item: any) => item.str).join(' ');
            fullText += pageText + '\\n';
        }
        
        return fullText.trim() || 'Aucun texte extractible trouvé dans le PDF (potentiellement un scan/image).';
    } catch (e) {
        console.error('PDF parsing error', e);
        throw e;
    }
}
