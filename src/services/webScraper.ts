/**
 * Built-in Web Scraper for Supplier Intelligence
 * 
 * Uses free, public APIs to gather real company data — no external backend needed.
 * Sources: Wikipedia/Wikidata, website meta tags, Open Corporates, HIBP.
 * 
 * Returns data in the same ResearchProfile shape expected by
 * buildCompanyInfo() / mapProfileToCrawlResults().
 */

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ScrapedProfile {
    basic_info?: {
        name?: string;
        website?: string;
        website_url?: string;
        linkedin_url?: string;
        linkedin?: string;
        description?: string;
        founded?: string;
        headquarters?: string;
        employees?: string;
        employee_count?: string;
        industry?: string;
        sector?: string;
        country?: string;
        is_it_company?: boolean;
        it_classification?: string;
        sub_services?: string[];
        logo_url?: string;
    };
    contact?: {
        official_website?: string;
        email?: string;
        phone?: string;
        address?: string;
    };
    social_media?: {
        linkedin?: string;
        twitter?: string;
        facebook?: string;
        github?: string;
    };
    security_compliance?: {
        iso_27001?: { name?: string; status?: string };
        soc2_type2?: boolean;
        gdpr_compliant?: boolean;
        has_security_page?: boolean;
        security_page_url?: string;
        has_trust_center?: boolean;
        trust_center_url?: string;
        other_certifications?: string[];
    };
    security_incidents?: {
        data_breaches?: Array<{
            date?: string;
            description?: string;
            records_affected?: string;
            data_types_exposed?: string[];
            severity?: string;
            source_url?: string;
        }>;
        breach_count?: number;
        last_breach_date?: string;
    };
    raw_sources?: Array<{
        title?: string;
        snippet?: string;
        url?: string;
        source?: string;
        type?: string;
        confidence?: number;
    }>;
    data_quality_score?: number;
}

export interface ScrapedResponse {
    company: string;
    completed_at: string;
    profile: ScrapedProfile;
}

function normalizeEntityName(value: string): string {
    return value
        .toLowerCase()
        .replace(/\b(inc|inc\.|ltd|ltd\.|llc|corp|corporation|company|co\.|group|holding|holdings|plc|sa|sas|sarl|ag|gmbh)\b/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function isLikelyCompanyMatch(query: string, candidate?: string): boolean {
    if (!candidate) return false;
    const q = normalizeEntityName(query);
    const c = normalizeEntityName(candidate);
    if (!q || !c) return false;
    if (q === c) return true;

    // For multi-word queries, we can check if the full query is inside the candidate
    if (q.split(' ').length > 1 && (q.includes(c) || c.includes(q))) return true;

    const qTokens = q.split(' ').filter((t) => t.length > 2);
    const cTokens = c.split(' ').filter((t) => t.length > 2);
    if (qTokens.length === 0 || cTokens.length === 0) return false;

    const overlap = qTokens.filter((t) => cTokens.includes(t)).length;
    // Divide by the maximum length to ensure the match represents a significant portion of BOTH strings
    const coverage = overlap / Math.max(qTokens.length, cTokens.length);
    return coverage >= 0.5;
}

// ─── Fetch helpers ───────────────────────────────────────────────────────────
//
// All public intelligence sources (Wikipedia, Wikidata, DuckDuckGo, HIBP,
// OpenCorporates) support CORS and are called directly from the browser.
//
// Company website HTML is fetched server-side via the `scrape-website`
// Supabase Edge Function — no third-party CORS proxies, no data leakage.

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? '';

async function fetchJson(url: string, timeoutMs = 8000): Promise<any | null> {
    try {
        const controller = new AbortController();
        const id = setTimeout(() => controller.abort(), timeoutMs);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(id);
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    }
}

/** POST to the `scrape-website` Edge Function with a given mode and URL. */
async function callScrapeEdgeFunction(url: string, mode: 'html' | 'json'): Promise<Response | null> {
    if (!SUPABASE_URL) return null;
    const endpoint = `${SUPABASE_URL}/functions/v1/scrape-website`;
    try {
        const controller = new AbortController();
        const id = setTimeout(() => controller.abort(), 15_000);
        const res = await fetch(endpoint, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                'Content-Type': 'application/json',
                ...(SUPABASE_ANON_KEY ? { 
                    apikey: SUPABASE_ANON_KEY,
                    Authorization: `Bearer ${SUPABASE_ANON_KEY}`
                } : {}),
            },
            body: JSON.stringify({ url, mode }),
        });
        clearTimeout(id);
        return res.ok ? res : null;
    } catch {
        return null;
    }
}

/**
 * Fetch a company website's HTML via the Edge Function (server-side, no CORS proxy).
 */
async function fetchWebsiteHtml(websiteUrl: string): Promise<{ html: string; finalUrl: string } | null> {
    const res = await callScrapeEdgeFunction(websiteUrl, 'html');
    if (!res) return null;
    try { return await res.json() as { html: string; finalUrl: string }; } catch { return null; }
}

/**
 * Fetch a CORS-blocked JSON API via the Edge Function.
 * Use this for any third-party API that rejects browser requests.
 */
async function fetchJsonViaEdge(apiUrl: string): Promise<{ data: unknown; finalUrl: string } | null> {
    const res = await callScrapeEdgeFunction(apiUrl, 'json');
    if (!res) return null;
    try { return await res.json() as { data: unknown; finalUrl: string }; } catch { return null; }
}

// ─── Wikipedia / Wikidata ───────────────────────────────────────────────────

async function scrapeWikipedia(companyName: string): Promise<Partial<ScrapedProfile>> {
    const profile: Partial<ScrapedProfile> = {};
    const raw_sources: ScrapedProfile['raw_sources'] = [];

    try {
        // 1. Search Wikipedia for the company
        const searchUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(companyName)}`;
        const wikiData = await fetchJson(searchUrl);

        if (wikiData && wikiData.extract && wikiData.type !== 'disambiguation' && isLikelyCompanyMatch(companyName, wikiData.title)) {
            profile.basic_info = {
                ...profile.basic_info,
                name: wikiData.title || companyName,
                description: wikiData.extract,
            };

            raw_sources.push({
                title: `Wikipedia: ${wikiData.title}`,
                snippet: wikiData.extract?.substring(0, 300),
                url: wikiData.content_urls?.desktop?.page,
                source: 'website',
                type: 'company_info',
                confidence: 0.85,
            });

            // 2. Try Wikidata for structured data
            if (wikiData.wikibase_item) {
                const wikidataInfo = await scrapeWikidata(wikiData.wikibase_item);
                if (wikidataInfo) {
                    profile.basic_info = { ...profile.basic_info, ...wikidataInfo };
                }
            }
        } else {
            // Fallback: search the API
            const searchApiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(companyName + ' company')}&format=json&origin=*&srlimit=3`;
            const searchResult = await fetchJson(searchApiUrl);

            if (searchResult?.query?.search?.length > 0) {
                const candidates = searchResult.query.search as Array<{ title: string }>;
                const matched = candidates.find((c) => isLikelyCompanyMatch(companyName, c.title));
                const pageTitle = matched?.title;

                if (!pageTitle) {
                    return profile;
                }

                // Get the summary of the top result
                const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`;
                const summary = await fetchJson(summaryUrl);

                if (summary?.extract && isLikelyCompanyMatch(companyName, summary.title)) {
                    profile.basic_info = {
                        ...profile.basic_info,
                        name: summary.title || companyName,
                        description: summary.extract,
                    };

                    raw_sources.push({
                        title: `Wikipedia: ${summary.title}`,
                        snippet: summary.extract?.substring(0, 300),
                        url: summary.content_urls?.desktop?.page,
                        source: 'website',
                        type: 'company_info',
                        confidence: 0.7,
                    });

                    if (summary.wikibase_item) {
                        const wikidataInfo = await scrapeWikidata(summary.wikibase_item);
                        if (wikidataInfo) {
                            profile.basic_info = { ...profile.basic_info, ...wikidataInfo };
                        }
                    }
                }
            }
        }
    } catch (err) {
        console.warn('[WebScraper] Wikipedia scrape failed:', err);
    }

    profile.raw_sources = raw_sources;
    return profile;
}

async function scrapeWikidata(wikidataId: string): Promise<Record<string, string | undefined> | null> {
    try {
        // SPARQL query for structured company data
        const sparql = `
      SELECT ?websiteUrl ?linkedinId ?founded ?hqLabel ?employeeCount ?industryLabel ?countryLabel WHERE {
        OPTIONAL { wd:${wikidataId} wdt:P856 ?websiteUrl . }
        OPTIONAL { wd:${wikidataId} wdt:P4264 ?linkedinId . }
        OPTIONAL { wd:${wikidataId} wdt:P571 ?founded . }
        OPTIONAL { wd:${wikidataId} wdt:P159 ?hq . ?hq rdfs:label ?hqLabel . FILTER(LANG(?hqLabel) = "en") }
        OPTIONAL { wd:${wikidataId} wdt:P1128 ?employeeCount . }
        OPTIONAL { wd:${wikidataId} wdt:P452 ?industry . ?industry rdfs:label ?industryLabel . FILTER(LANG(?industryLabel) = "en") }
        OPTIONAL { wd:${wikidataId} wdt:P17 ?country . ?country rdfs:label ?countryLabel . FILTER(LANG(?countryLabel) = "en") }
      } LIMIT 1
    `.trim();

        const url = `https://query.wikidata.org/sparql?query=${encodeURIComponent(sparql)}&format=json`;
        const data = await fetchJson(url);

        if (!data?.results?.bindings?.length) return null;

        const b = data.results.bindings[0];
        const result: Record<string, string | undefined> = {};

        if (b.websiteUrl?.value) result.website = b.websiteUrl.value;
        if (b.linkedinId?.value) result.linkedin_url = `https://www.linkedin.com/company/${b.linkedinId.value}`;
        if (b.founded?.value) result.founded = b.founded.value.substring(0, 4); // year only
        if (b.hqLabel?.value) result.headquarters = b.hqLabel.value;
        if (b.employeeCount?.value) result.employee_count = b.employeeCount.value;
        if (b.industryLabel?.value) result.industry = b.industryLabel.value;
        if (b.countryLabel?.value) result.country = b.countryLabel.value;

        return result;
    } catch (err) {
        console.warn('[WebScraper] Wikidata scrape failed:', err);
        return null;
    }
}

// ─── Website Meta Tag Scraping ──────────────────────────────────────────────

async function scrapeWebsite(websiteUrl: string | undefined): Promise<Partial<ScrapedProfile>> {
    if (!websiteUrl) return {};
    const profile: Partial<ScrapedProfile> = {};

    try {
        // Normalize URL
        let url = websiteUrl;
        if (!url.startsWith('http')) url = 'https://' + url;

        // Fetch HTML server-side via Edge Function — no CORS proxy, no data leakage
        const result = await fetchWebsiteHtml(url);
        if (!result) return {};
        const html = result.html;
        if (!html) return {};

        // Extract meta tags
        const metaDesc = extractMeta(html, 'description') || extractMeta(html, 'og:description');
        const metaTitle = extractMeta(html, 'og:title') || extractTag(html, 'title');
        const metaImage = extractMeta(html, 'og:image');
        const metaSiteName = extractMeta(html, 'og:site_name');

        if (metaDesc || metaTitle) {
            profile.basic_info = {
                ...profile.basic_info,
                description: metaDesc || undefined,
                name: metaSiteName || metaTitle || undefined,
            };
        }

        // Look for social media links
        const socialMedia: ScrapedProfile['social_media'] = {};
        const linkedinMatch = html.match(/href=["'](https?:\/\/(?:www\.)?linkedin\.com\/company\/[^"'\s]+)["']/i);
        if (linkedinMatch) socialMedia.linkedin = linkedinMatch[1];

        const twitterMatch = html.match(/href=["'](https?:\/\/(?:www\.)?(?:twitter|x)\.com\/[^"'\s]+)["']/i);
        if (twitterMatch) socialMedia.twitter = twitterMatch[1];

        const githubMatch = html.match(/href=["'](https?:\/\/(?:www\.)?github\.com\/[^"'\s]+)["']/i);
        if (githubMatch) socialMedia.github = githubMatch[1];

        const facebookMatch = html.match(/href=["'](https?:\/\/(?:www\.)?facebook\.com\/[^"'\s]+)["']/i);
        if (facebookMatch) socialMedia.facebook = facebookMatch[1];

        if (Object.keys(socialMedia).length > 0) {
            profile.social_media = socialMedia;
        }

        // Look for contact email
        const emailMatch = html.match(/href=["']mailto:([^"'\s]+)["']/i);
        if (emailMatch) {
            profile.contact = { ...profile.contact, email: emailMatch[1], official_website: url };
        } else {
            profile.contact = { ...profile.contact, official_website: url };
        }

        // Look for security/trust pages
        const securityCompliance: ScrapedProfile['security_compliance'] = {};
        const htmlLower = html.toLowerCase();

        // Security page detection
        const securityPageMatch = html.match(/href=["']([^"']*(?:security|securite|trust)[^"']*)["']/i);
        if (securityPageMatch) {
            const secUrl = securityPageMatch[1].startsWith('http')
                ? securityPageMatch[1]
                : new URL(securityPageMatch[1], url).toString();
            securityCompliance.has_security_page = true;
            securityCompliance.security_page_url = secUrl;
        }

        // Trust center detection
        const trustMatch = html.match(/href=["']([^"']*trust[- ]?center[^"']*)["']/i);
        if (trustMatch) {
            const trustUrl = trustMatch[1].startsWith('http')
                ? trustMatch[1]
                : new URL(trustMatch[1], url).toString();
            securityCompliance.has_trust_center = true;
            securityCompliance.trust_center_url = trustUrl;
        }

        // Certification mentions
        const certs: string[] = [];
        if (htmlLower.includes('iso 27001') || htmlLower.includes('iso27001')) {
            securityCompliance.iso_27001 = { name: 'ISO 27001', status: 'Mentioned on website' };
            certs.push('ISO 27001');
        }
        if (htmlLower.includes('soc 2') || htmlLower.includes('soc2')) {
            securityCompliance.soc2_type2 = true;
            certs.push('SOC 2');
        }
        if (htmlLower.includes('gdpr') || htmlLower.includes('rgpd')) {
            securityCompliance.gdpr_compliant = true;
            certs.push('GDPR/RGPD');
        }
        if (htmlLower.includes('pci dss') || htmlLower.includes('pci-dss')) certs.push('PCI DSS');
        if (htmlLower.includes('hipaa')) certs.push('HIPAA');
        if (htmlLower.includes('iso 9001')) certs.push('ISO 9001');
        if (htmlLower.includes('iso 14001')) certs.push('ISO 14001');
        if (htmlLower.includes('hds') || htmlLower.includes('health data hosting')) certs.push('HDS');

        if (certs.length > 0) securityCompliance.other_certifications = certs;

        if (Object.keys(securityCompliance).length > 0) {
            profile.security_compliance = securityCompliance;
        }

        // Raw source
        profile.raw_sources = [
            {
                title: `Website: ${metaSiteName || metaTitle || url}`,
                snippet: metaDesc?.substring(0, 200) || `Scraped from ${url}`,
                url,
                source: 'website',
                type: 'company_info',
                confidence: 0.8,
            },
        ];
    } catch (err) {
        console.warn('[WebScraper] Website scrape failed:', err);
    }

    return profile;
}

function extractMeta(html: string, name: string): string | null {
    // Match meta name="..." or meta property="..."
    const regex = new RegExp(
        `<meta\\s+(?:[^>]*?)(?:name|property)=["']${name}["']\\s+content=["']([^"']*)["']|<meta\\s+content=["']([^"']*)["']\\s+(?:name|property)=["']${name}["']`,
        'i'
    );
    const match = html.match(regex);
    return match ? (match[1] || match[2] || null) : null;
}

function extractTag(html: string, tag: string): string | null {
    const regex = new RegExp(`<${tag}[^>]*>([^<]+)</${tag}>`, 'i');
    const match = html.match(regex);
    return match ? match[1].trim() : null;
}

// ─── Open Corporates ────────────────────────────────────────────────────────

async function scrapeOpenCorporates(companyName: string): Promise<Partial<ScrapedProfile>> {
    const profile: Partial<ScrapedProfile> = {};

    try {
        // OpenCorporates blocks browser CORS — route through the Edge Function
        const url = `https://api.opencorporates.com/v0.4/companies/search?q=${encodeURIComponent(companyName)}&format=json&per_page=3`;
        const result = await fetchJsonViaEdge(url);
        const data = result?.data as any;

        if (data?.results?.companies?.length > 0) {
            const company = data.results.companies[0].company;

            // Only use if the name is a reasonable match
            if (company.name && isNameSimilar(companyName, company.name)) {
                profile.basic_info = {
                    ...profile.basic_info,
                    name: company.name,
                    country: company.jurisdiction_code?.toUpperCase(),
                };

                if (company.registered_address?.locality) {
                    profile.basic_info.headquarters = company.registered_address.locality;
                }

                if (company.incorporation_date) {
                    profile.basic_info.founded = company.incorporation_date.substring(0, 4);
                }

                profile.raw_sources = [{
                    title: `Open Corporates: ${company.name}`,
                    snippet: `Registered in ${company.jurisdiction_code}, status: ${company.company_type || 'unknown'}`,
                    url: company.opencorporates_url,
                    source: 'website',
                    type: 'company_info',
                    confidence: 0.75,
                }];
            }
        }
    } catch (err) {
        console.warn('[WebScraper] Open Corporates scrape failed:', err);
    }

    return profile;
}

function isNameSimilar(a: string, b: string): boolean {
    const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const na = normalize(a);
    const nb = normalize(b);
    return nb.includes(na) || na.includes(nb) || levenshteinSimilarity(na, nb) > 0.6;
}

function levenshteinSimilarity(a: string, b: string): number {
    if (a.length === 0 || b.length === 0) return 0;
    const maxLen = Math.max(a.length, b.length);
    const matrix: number[][] = [];

    for (let i = 0; i <= a.length; i++) {
        matrix[i] = [i];
        for (let j = 1; j <= b.length; j++) {
            if (i === 0) {
                matrix[i][j] = j;
            } else {
                const cost = a[i - 1] === b[j - 1] ? 0 : 1;
                matrix[i][j] = Math.min(
                    matrix[i - 1][j] + 1,
                    matrix[i][j - 1] + 1,
                    matrix[i - 1][j - 1] + cost,
                );
            }
        }
    }

    return 1 - matrix[a.length][b.length] / maxLen;
}

// ─── Have I Been Pwned (public breach data) ─────────────────────────────────

async function scrapeBreaches(companyName: string, domain?: string): Promise<Partial<ScrapedProfile>> {
    const profile: Partial<ScrapedProfile> = {};

    try {
        // HIBP's public breach list (no API key required)
        const url = 'https://haveibeenpwned.com/api/v3/breaches';
        const breaches = await fetchJson(url);

        if (!breaches || !Array.isArray(breaches)) return {};

        const nameLower = companyName.toLowerCase();
        const domainClean = domain?.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]?.toLowerCase();

        // Find breaches matching the company name or domain
        const matched = breaches.filter((b: any) => {
            const bName = (b.Name || '').toLowerCase();
            const bDomain = (b.Domain || '').toLowerCase();
            const bTitle = (b.Title || '').toLowerCase();

            return (
                bName.includes(nameLower) ||
                bTitle.includes(nameLower) ||
                nameLower.includes(bName) ||
                (domainClean && bDomain === domainClean)
            );
        });

        if (matched.length > 0) {
            profile.security_incidents = {
                breach_count: matched.length,
                last_breach_date: matched.sort((a: any, b: any) =>
                    new Date(b.BreachDate).getTime() - new Date(a.BreachDate).getTime()
                )[0]?.BreachDate,
                data_breaches: matched.slice(0, 5).map((b: any) => ({
                    date: b.BreachDate,
                    description: b.Description?.replace(/<[^>]+>/g, '').substring(0, 500) || `${b.Title} data breach`,
                    records_affected: b.PwnCount ? String(b.PwnCount) : undefined,
                    data_types_exposed: b.DataClasses || [],
                    severity: b.PwnCount > 1000000 ? 'Critical' : b.PwnCount > 100000 ? 'High' : 'Medium',
                    source_url: `https://haveibeenpwned.com/PwnedWebsites#${b.Name}`,
                })),
            };

            profile.raw_sources = matched.slice(0, 3).map((b: any) => ({
                title: `Breach: ${b.Title}`,
                snippet: `${b.PwnCount || 'Unknown'} records affected on ${b.BreachDate}`,
                url: `https://haveibeenpwned.com/PwnedWebsites#${b.Name}`,
                source: 'news',
                type: 'threat_intel',
                confidence: 0.9,
            }));
        }
    } catch (err) {
        console.warn('[WebScraper] HIBP scrape failed:', err);
    }

    return profile;
}

// ─── DuckDuckGo Instant Answer (supplementary) ─────────────────────────────

async function scrapeDuckDuckGo(companyName: string): Promise<Partial<ScrapedProfile>> {
    const profile: Partial<ScrapedProfile> = {};

    try {
        const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(companyName)}&format=json&no_html=1&skip_disambig=1`;
        const data = await fetchJson(url);

        if (data && (data.Abstract || data.AbstractText)) {
            const abstract = data.Abstract || data.AbstractText;
            if (abstract && abstract.length > 30) {
                profile.basic_info = {
                    ...profile.basic_info,
                    description: abstract,
                };

                if (data.AbstractURL) {
                    profile.raw_sources = [{
                        title: `DuckDuckGo: ${data.Heading || companyName}`,
                        snippet: abstract.substring(0, 200),
                        url: data.AbstractURL,
                        source: 'website',
                        type: 'company_info',
                        confidence: 0.7,
                    }];
                }
            }
        }

        // Extract related topics as sub-services/products
        if (data?.RelatedTopics?.length > 0) {
            const subServices = data.RelatedTopics
                .filter((t: any) => t.Text && t.Text.length > 5 && t.Text.length < 100)
                .map((t: any) => t.Text.split(' - ')[0])
                .slice(0, 10);

            if (subServices.length > 0) {
                profile.basic_info = {
                    ...profile.basic_info,
                    sub_services: subServices,
                };
            }
        }
    } catch (err) {
        console.warn('[WebScraper] DuckDuckGo scrape failed:', err);
    }

    return profile;
}

// ─── Merge Profiles ─────────────────────────────────────────────────────────

function mergeProfiles(...profiles: Partial<ScrapedProfile>[]): ScrapedProfile {
    const merged: ScrapedProfile = {
        basic_info: {},
        contact: {},
        social_media: {},
        security_compliance: {},
        security_incidents: {},
        raw_sources: [],
        data_quality_score: 0,
    };

    for (const p of profiles) {
        // Merge basic_info (first-write wins for each field)
        if (p.basic_info) {
            for (const [key, value] of Object.entries(p.basic_info)) {
                if (value !== undefined && value !== null && value !== '') {
                    const existing = (merged.basic_info as any)?.[key];
                    if (!existing || existing === '') {
                        (merged.basic_info as any)[key] = value;
                    }
                }
            }
        }

        // Merge contact
        if (p.contact) {
            for (const [key, value] of Object.entries(p.contact)) {
                if (value && !(merged.contact as any)?.[key]) {
                    (merged.contact as any)[key] = value;
                }
            }
        }

        // Merge social media
        if (p.social_media) {
            for (const [key, value] of Object.entries(p.social_media)) {
                if (value && !(merged.social_media as any)?.[key]) {
                    (merged.social_media as any)[key] = value;
                }
            }
        }

        // Merge security compliance
        if (p.security_compliance) {
            merged.security_compliance = { ...merged.security_compliance, ...p.security_compliance };
            // Merge certifications arrays
            if (p.security_compliance.other_certifications?.length) {
                const existing = merged.security_compliance!.other_certifications || [];
                const newCerts = p.security_compliance.other_certifications.filter(c => !existing.includes(c));
                merged.security_compliance!.other_certifications = [...existing, ...newCerts];
            }
        }

        // Merge security incidents (prefer the one with more breaches)
        if (p.security_incidents) {
            const currentCount = merged.security_incidents?.breach_count || 0;
            const newCount = p.security_incidents.breach_count || 0;
            if (newCount > currentCount) {
                merged.security_incidents = p.security_incidents;
            }
        }

        // Append raw sources
        if (p.raw_sources) {
            merged.raw_sources = [...(merged.raw_sources || []), ...p.raw_sources];
        }
    }

    // Compute data quality score
    let score = 0;
    if (merged.basic_info?.description) score += 20;
    if (merged.basic_info?.website || merged.basic_info?.website_url) score += 10;
    if (merged.basic_info?.industry || merged.basic_info?.sector) score += 10;
    if (merged.basic_info?.country) score += 10;
    if (merged.basic_info?.employee_count || merged.basic_info?.employees) score += 10;
    if (merged.basic_info?.founded) score += 5;
    if (merged.basic_info?.headquarters) score += 5;
    if (merged.basic_info?.linkedin_url || merged.social_media?.linkedin) score += 5;
    if (merged.contact?.official_website) score += 5;
    if (merged.security_compliance && Object.keys(merged.security_compliance).length > 0) score += 10;
    if ((merged.raw_sources?.length || 0) > 2) score += 10;
    merged.data_quality_score = Math.min(score, 100);

    return merged;
}

// ─── Main Scraper Function ──────────────────────────────────────────────────

export async function scrapeCompanyIntelligence(
    companyName: string,
    onProgress?: (stage: string, progress: number) => void,
): Promise<ScrapedResponse> {
    onProgress?.('Searching Wikipedia...', 10);

    // Phase 1: Get Wikipedia data first (gives us website URL, description, etc.)
    const wikiProfile = await scrapeWikipedia(companyName);

    onProgress?.('Analyzing DuckDuckGo...', 25);
    const ddgProfile = await scrapeDuckDuckGo(companyName);

    // Extract website URL for next phases
    const websiteUrl =
        wikiProfile.basic_info?.website ||
        wikiProfile.contact?.official_website ||
        ddgProfile.basic_info?.website;

    // Phase 2: Parallel scraping of remaining sources
    onProgress?.('Scanning website and databases...', 40);

    const [websiteProfile, openCorpProfile, breachProfile] = await Promise.allSettled([
        scrapeWebsite(websiteUrl),
        scrapeOpenCorporates(companyName),
        scrapeBreaches(companyName, websiteUrl),
    ]);

    onProgress?.('Merging data...', 80);

    // Merge all profiles (order matters: earlier = higher priority)
    const merged = mergeProfiles(
        wikiProfile,
        websiteProfile.status === 'fulfilled' ? websiteProfile.value : {},
        ddgProfile,
        openCorpProfile.status === 'fulfilled' ? openCorpProfile.value : {},
        breachProfile.status === 'fulfilled' ? breachProfile.value : {},
    );

    // Ensure the company name is set
    if (!merged.basic_info?.name) {
        merged.basic_info = { ...merged.basic_info, name: companyName };
    }

    onProgress?.('Done', 100);

    return {
        company: companyName,
        completed_at: new Date().toISOString(),
        profile: merged,
    };
}
