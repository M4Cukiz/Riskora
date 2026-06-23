/**
 * documentValidator.ts
 *
 * Two-layer document validation for supplier evidence uploads:
 *  Layer 1 — Client-side heuristics (instant): file type, size, filename keywords
 *  Layer 2 — AI validation via Supabase Edge Function (async): content relevance
 */

import { supabase } from 'integrations/supabase/client';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ValidationStatus = 'pending' | 'checking' | 'valid' | 'warning' | 'invalid';

export interface ValidationResult {
    status: ValidationStatus;
    confidence: number;        // 0–100
    messageFr: string;         // User-facing message in French
    detectedType?: string;     // What the AI thinks the document is
}

// ─── Constants ────────────────────────────────────────────────────────────────

const ALLOWED_MIME_PREFIXES = [
    'application/pdf',
    'image/',
    'application/msword',
    'application/vnd.openxmlformats-officedocument',
    'application/vnd.ms-excel',
    'application/vnd.ms-powerpoint',
    'text/',
];

const BLOCKED_EXTENSIONS = [
    '.exe', '.bat', '.cmd', '.msi', '.dll', '.sh', '.com',
    '.mp3', '.mp4', '.avi', '.mov', '.wav', '.flac',
    '.zip', '.rar', '.7z', '.tar', '.gz',
];

const MIN_DOC_SIZE = 1_024;       // 1 KB – below this it's probably empty
const MAX_DOC_SIZE = 25_000_000;  // 25 MB

// ─── Layer 1: Client-Side Heuristics ──────────────────────────────────────────

/**
 * Instant, synchronous validation that runs in the browser.
 * Returns a ValidationResult indicating first-pass acceptance or rejection.
 */
export function validateFileBasics(
    file: { name: string; size: number; type: string },
    expectedDescription: string,
): ValidationResult {
    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));

    // 1. Blocked extensions
    if (BLOCKED_EXTENSIONS.some(b => ext === b)) {
        return {
            status: 'invalid',
            confidence: 100,
            messageFr: `File type not allowed (${ext}). Please provide a PDF, image, or office document.`,
        };
    }

    // 2. MIME type check
    const mimeOk = ALLOWED_MIME_PREFIXES.some(prefix => file.type.startsWith(prefix));
    if (file.type && !mimeOk) {
        return {
            status: 'warning',
            confidence: 60,
            messageFr: `The file type (${file.type}) is unusual for supporting evidence. Verify that it is the correct document.`,
        };
    }

    // 3. Size check
    if (file.size < MIN_DOC_SIZE) {
        return {
            status: 'warning',
            confidence: 70,
            messageFr: 'The file seems too small to contain a valid document.',
        };
    }
    if (file.size > MAX_DOC_SIZE) {
        return {
            status: 'invalid',
            confidence: 100,
            messageFr: 'The file exceeds the maximum size of 25 MB.',
        };
    }

    // 4. Filename keyword heuristic
    const filenameScore = computeFilenameRelevance(file.name, expectedDescription);
    if (filenameScore > 0.4) {
        return {
            status: 'valid',
            confidence: 65,
            messageFr: 'The filename appears to match the expected evidence. ✓',
        };
    }

    // No strong signal either way → pending deeper analysis
    return {
        status: 'pending',
        confidence: 50,
        messageFr: 'File accepted. In-depth verification in progress…',
    };
}

/**
 * Simple keyword overlap between filename and expected description.
 * Returns 0–1 score.
 */
function computeFilenameRelevance(filename: string, description: string): number {
    const normalize = (s: string) =>
        s.toLowerCase()
            .replace(/[_\-\.]/g, ' ')
            .replace(/[^a-zà-ÿ0-9\s]/g, '')
            .split(/\s+/)
            .filter(w => w.length > 2);

    const fileWords = new Set(normalize(filename));
    const descWords = normalize(description);

    if (descWords.length === 0) return 0;

    let matches = 0;
    for (const word of descWords) {
        if (fileWords.has(word)) matches++;
    }

    return matches / descWords.length;
}

// ─── Layer 2: AI Validation via Edge Function ─────────────────────────────────

/**
 * Calls the Supabase Edge Function `validate-document` to perform
 * deep content analysis using OpenAI GPT-4o-mini.
 *
 * Falls back gracefully to "pending" if the function is unavailable.
 */
export async function validateDocumentContent(
    fileBase64: string,
    fileName: string,
    fileType: string,
    questionText: string,
    expectedDescription: string,
    questionnaireToken?: string,
): Promise<ValidationResult> {
    try {
        const { data, error } = await supabase.functions.invoke('validate-document', {
            body: {
                fileBase64: fileBase64.slice(0, 5_000_000), // Cap payload size to 5MB (first ~3.7MB of content)
                fileName,
                fileType,
                questionText,
                expectedDescription,
                questionnaireToken,
            },
        });

        if (error) {
            console.warn('Document validation Edge Function error:', error);
            return {
                status: 'pending',
                confidence: 0,
                messageFr: 'Automatic verification unavailable. The document will be reviewed manually.',
            };
        }

        // Parse edge function response
        const result = data as {
            is_relevant: boolean;
            confidence: number;
            reason_fr: string;
            detected_type?: string;
        };

        if (result.is_relevant) {
            return {
                status: result.confidence >= 70 ? 'valid' : 'warning',
                confidence: result.confidence,
                messageFr: result.reason_fr || 'The document appears relevant. ✓',
                detectedType: result.detected_type,
            };
        } else {
            return {
                status: result.confidence >= 70 ? 'invalid' : 'warning',
                confidence: result.confidence,
                messageFr: result.reason_fr || 'This document does not appear to match the expected evidence.',
                detectedType: result.detected_type,
            };
        }
    } catch (err) {
        console.warn('Document validation failed:', err);
        return {
            status: 'pending',
            confidence: 0,
            messageFr: 'Automatic verification unavailable.',
        };
    }
}
