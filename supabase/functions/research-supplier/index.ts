import { serve } from "https://deno.land/std@0.192.0/http/server.ts";

const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
const ALLOWED_ORIGINS = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    ...(Deno.env.get('ALLOWED_ORIGINS') || '').split(',').map((o: string) => o.trim()).filter(Boolean),
];

function getCorsHeaders(req: Request) {
    const origin = req.headers.get('origin');
    const allowOrigin = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0] || '*';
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

serve(async (req: Request) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    try {
        if (req.method !== 'POST') {
            return jsonResponse(req, 405, { error: 'Method not allowed' });
        }

        const { companyName } = await req.json();

        if (!companyName || typeof companyName !== 'string') {
            return jsonResponse(req, 400, { error: 'companyName is required' });
        }

        if (!OPENAI_API_KEY) {
            console.warn('OPENAI_API_KEY is not set. Cannot perform AI OSINT.');
            return jsonResponse(req, 500, { error: 'OpenAI API key not configured on server' });
        }

        const systemPrompt = `You are an expert TPRM (Third-Party Risk Management) OSINT agent.
Your objective is to identify a company based on the provided name and return structured intelligence about them.
Use your internal knowledge to gather their basic information, determine if they are an IT supplier (e.g., software, cloud, hardware, IT consulting), and list any known security certifications or past data breaches.

You MUST respond strictly with a valid JSON object. Do not include markdown formatting or any other text.
The JSON must follow this exact TypeScript interface:

{
    "basic_info": {
        "name": "Exact official company name",
        "website": "https://www.example.com",
        "linkedin_url": "https://www.linkedin.com/company/example",
        "description": "A 2-3 sentence summary of what the company does.",
        "founded": "YYYY",
        "headquarters": "City, Country",
        "employees": "e.g. 50-250, 10,000+",
        "industry": "e.g. Cloud Computing, Finance, Manufacturing",
        "country": "Primary country of operation",
        "is_it_company": true or false
    },
    "security_compliance": {
        "iso_27001": { "name": "ISO 27001", "status": "Certified/Unknown" },
        "soc2_type2": true or false or null,
        "gdpr_compliant": true or false or null
    },
    "security_incidents": {
        "breach_count": 0,
        "data_breaches": [
            { "date": "YYYY-MM", "description": "Brief description of the breach", "severity": "High/Medium/Low" }
        ]
    }
}`;

        const userPrompt = `Company Name to investigate: "${companyName}"`;

        const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${OPENAI_API_KEY}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt },
                ],
                temperature: 0.1, // Keep it deterministic and factual
                max_tokens: 800,
                response_format: { type: 'json_object' },
            }),
        });

        if (!openaiResponse.ok) {
            const errText = await openaiResponse.text();
            console.error('OpenAI API error:', openaiResponse.status, errText);
            return jsonResponse(req, 502, { error: 'Failed to communicate with AI provider' });
        }

        const openaiData = await openaiResponse.json();
        let content = openaiData.choices?.[0]?.message?.content || '{}';

        // Clean up markdown code blocks if the agent still included them
        content = content.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();

        const profile = JSON.parse(content);
        
        // Calculate a data quality score
        let score = 0;
        if (profile.basic_info?.name) score += 20;
        if (profile.basic_info?.website) score += 20;
        if (profile.basic_info?.description) score += 20;
        if (profile.basic_info?.industry) score += 20;
        if (profile.basic_info?.employees) score += 20;
        profile.data_quality_score = Math.min(score, 100);

        return jsonResponse(req, 200, profile);

    } catch (err: any) {
        console.error('research-supplier edge function error:', err);
        return jsonResponse(req, 500, { error: err.message || 'Internal Server Error' });
    }
});
