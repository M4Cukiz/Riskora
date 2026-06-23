import { CrawlResult, IntelligenceDataType, IntelligenceSource } from '@/types/database';
import { supabase } from 'integrations/supabase/client';
import { scrapeCompanyIntelligence } from '@/services/webScraper';

// Never call a localhost/127.x research API from a production build — it will
// always fail and just delays falling through to the built-in web scraper.
const _rawResearchApiUrl = (import.meta.env.VITE_RESEARCH_API_URL ?? '').replace(/\/$/, '');
const _isLocalhost = /^https?:\/\/(localhost|127\.|0\.0\.0\.0)/i.test(_rawResearchApiUrl);
const RESEARCH_API_URL = (import.meta.env.PROD && _isLocalhost) ? '' : _rawResearchApiUrl;
const CACHE_EXPIRY_DAYS = 90;

// Supabase rpc client is untyped for legacy procedures
const supabaseRpc = supabase as any;

type CompanySize = 'Micro' | 'Small' | 'Medium' | 'Large' | 'Enterprise';
type ServiceType = 'IT' | 'Non-IT';

type CompanyIntelligence = {
  companyInfo: {
    name: string;
    website?: string;
    linkedinUrl?: string;
    description?: string;
    founded?: string;
    headquarters?: string;
    employees?: string;
    industry?: string;
    country?: string;
    companySize?: CompanySize;
    isItSupplier?: boolean;
  };
  crawlResults: CrawlResult[];
  rawData: Record<string, unknown>;
  fromCache?: boolean;
};

interface CacheEntry {
  id: string;
  company_name: string;
  company_name_normalized: string;
  website: string | null;
  linkedin_url: string | null;
  description: string | null;
  founded: string | null;
  headquarters: string | null;
  employees: string | null;
  industry: string | null;
  country: string | null;
  is_it_supplier: boolean | null;
  crawl_results: CrawlResult[];
  source: string;
  search_count: number;
  last_searched_at: string;
  last_searched_by: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

interface ResearchBasicInfo {
  name?: string;
  website?: string;
  website_url?: string;
  linkedin_url?: string;
  linkedin?: string;
  description?: string;
  founded?: string;
  headquarters?: string;
  employees?: string;
  employee_count?: string;  // API uses 'employee_count', not 'employees'
  industry?: string;
  sector?: string;  // Same as industry (line of business), just different API field name
  country?: string;
  is_it_company?: boolean;
  it_classification?: string;
  sub_services?: string[];  // Services/products offered by the company
  [key: string]: unknown;  // Allow any other fields from API
}

interface ResearchComplianceEntry {
  title?: string;
  status?: string;
  details?: string;
  evidence?: string;
  confidence?: number;
  source?: string;
}

interface ResearchIncidentEntry {
  title?: string;
  description?: string;
  date?: string;
  severity?: string;
  confidence?: number;
  source?: string;
}

interface ResearchRawSource {
  title?: string;
  snippet?: string;
  url?: string;
  source?: string;
  type?: string;
  confidence?: number;
  data?: string;
}

interface ResearchContact {
  official_website?: string;
  email?: string;
  phone?: string;
  address?: string;
  support_email?: string;
  security_contact?: string;
}

interface ResearchSocialMedia {
  linkedin?: string;
  twitter?: string;
  facebook?: string;
  github?: string;
  youtube?: string;
}

interface ResearchIsoCertification {
  name?: string;
  status?: string;
  expiry_date?: string;
  certification_body?: string;
  scope?: string;
}

interface ResearchSecurityCompliance {
  iso_27001?: ResearchIsoCertification;
  iso_27017?: ResearchIsoCertification;
  iso_27018?: ResearchIsoCertification;
  iso_9001?: ResearchIsoCertification;
  iso_14001?: ResearchIsoCertification;
  iso_22301?: ResearchIsoCertification;
  soc2_type1?: boolean;
  soc2_type2?: boolean;
  soc1?: boolean;
  pci_dss?: boolean;
  hipaa_compliant?: boolean;
  gdpr_compliant?: boolean;
  fedramp?: boolean;
  other_certifications?: string[];
  has_security_page?: boolean;
  security_page_url?: string;
  has_trust_center?: boolean;
  trust_center_url?: string;
  has_bug_bounty?: boolean;
  bug_bounty_url?: string;
}

interface ResearchDataBreach {
  date?: string;
  description?: string;
  records_affected?: string;
  data_types_exposed?: string[];
  source_url?: string;
  severity?: string;
}

interface ResearchSecurityIncidents {
  data_breaches?: ResearchDataBreach[];
  breach_count?: number;
  last_breach_date?: string;
  cve_vulnerabilities?: unknown[];
  cve_count?: number;
  critical_cve_count?: number;
  security_incidents?: unknown[];
  ransomware_history?: boolean;
}

interface ResearchRiskIndicator {
  category?: string;
  indicator?: string;
  severity?: string;
  details?: string;
}

interface ResearchProfile {
  basic_info?: ResearchBasicInfo;
  contact?: ResearchContact;
  social_media?: ResearchSocialMedia;
  security_compliance?: ResearchSecurityCompliance;
  security_incidents?: ResearchSecurityIncidents;
  overall_risk_indicators?: ResearchRiskIndicator[];
  raw_sources?: ResearchRawSource[];
  search_timestamp?: string;
  data_quality_score?: number;
  [key: string]: unknown;
}

interface ResearchResponse {
  company: string;
  completed_at?: string;
  profile?: ResearchProfile;
}

const KNOWN_COMPANIES = [
  'Microsoft', 'Google', 'Amazon', 'AWS', 'Apple', 'Meta', 'Facebook',
  'Salesforce', 'Oracle', 'SAP', 'IBM', 'Cisco', 'Adobe', 'VMware',
  'ServiceNow', 'Workday', 'Slack', 'Zoom', 'Dropbox', 'Box',
  'OVHcloud', 'Scaleway', 'Clever Cloud', 'Datadog', 'Splunk',
  'CrowdStrike', 'Palo Alto Networks', 'Fortinet', 'Check Point',
  'Accenture', 'Capgemini', 'Atos', 'Sopra Steria', 'CGI',
  'Deloitte', 'PwC', 'EY', 'KPMG', 'McKinsey', 'BCG',
  'Orange Business', 'Bouygues Telecom', 'SFR', 'Free Pro',
  'DocuSign', 'Stripe', 'PayPal', 'Square', 'Twilio', 'SendGrid',
  'MongoDB', 'Snowflake', 'Elastic', 'Redis', 'Confluent',
  'GitLab', 'GitHub', 'Atlassian', 'Jira', 'Bitbucket',
  'HubSpot', 'Mailchimp', 'Zendesk', 'Intercom', 'Freshworks',
  'Cloudflare', 'Fastly', 'Akamai', 'Imperva',
];

function normalizeCompanyName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[^a-zA-Z0-9àâäéèêëïîôùûüÿçœæ\s]/g, '');
}

function normalizeEntityName(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b(inc|inc\.|ltd|ltd\.|llc|corp|corporation|company|co\.|group|holding|holdings|plc|sa|sas|sarl|ag|gmbh)\b/g, '')
    .replace(/[^a-z0-9àâäéèêëïîôùûüÿçœæ\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyCompanyMatch(query: string, candidate?: string): boolean {
  if (!candidate) return false;
  const q = normalizeEntityName(query);
  const c = normalizeEntityName(candidate);
  if (!q || !c) return false;
  if (q === c || q.includes(c) || c.includes(q)) return true;

  const qTokens = q.split(' ').filter((t) => t.length > 2);
  const cTokens = c.split(' ').filter((t) => t.length > 2);
  if (qTokens.length === 0 || cTokens.length === 0) return false;

  const overlap = qTokens.filter((t) => cTokens.includes(t)).length;
  const coverage = overlap / Math.max(1, Math.min(qTokens.length, cTokens.length));
  return coverage >= 0.7;
}

function buildVerificationWarning(companyName: string): CrawlResult {
  return {
    source: 'manual',
    dataType: 'company_info',
    title: 'Verification required',
    content: `The results retrieved did not reliably match ${companyName}. Please verify the name, website, or LinkedIn before continuing.`,
    confidenceScore: 0.2,
    foundAt: new Date().toISOString(),
  };
}

async function getCachedIntelligence(companyName: string): Promise<CompanyIntelligence | null> {
  try {
    const normalized = normalizeCompanyName(companyName);
    const { data, error } = await supabaseRpc.rpc('get_cached_intelligence', { p_normalized_name: normalized });

    if (error || !data || !Array.isArray(data) || data.length === 0) {
      return null;
    }

    const cacheData = data[0] as CacheEntry;
    if (new Date(cacheData.expires_at) < new Date()) {
      return null;
    }

    const { data: { user } } = await supabase.auth.getUser();
    await supabaseRpc.rpc('increment_cache_search_count', {
      p_cache_id: cacheData.id,
      p_user_id: user?.id,
    });

    return {
      companyInfo: {
        name: cacheData.company_name,
        website: cacheData.website || undefined,
        linkedinUrl: cacheData.linkedin_url || undefined,
        description: cacheData.description || undefined,
        founded: cacheData.founded || undefined,
        headquarters: cacheData.headquarters || undefined,
        employees: cacheData.employees || undefined,
        industry: cacheData.industry || undefined,
        country: cacheData.country || undefined,
        companySize: inferCompanySize(cacheData.employees || undefined, cacheData.company_name, cacheData.industry || undefined),
        isItSupplier: cacheData.is_it_supplier !== null ? cacheData.is_it_supplier : determineIsItSupplier(
          undefined, // is_it_company not stored in cache
          undefined, // it_classification not stored in cache
          undefined, // sector not stored in cache
          cacheData.industry || undefined,
          cacheData.description || undefined
        ),
      },
      crawlResults: cacheData.crawl_results || [],
      rawData: {},
      fromCache: true,
    } as CompanyIntelligence;
  } catch (error) {
    console.error('Error checking cache:', error);
    return null;
  }
}

async function saveToCache(companyName: string, intelligence: CompanyIntelligence): Promise<void> {
  try {
    const normalized = normalizeCompanyName(companyName);
    const { data: { user } } = await supabase.auth.getUser();

    const cacheEntry = {
      p_company_name: companyName,
      p_company_name_normalized: normalized,
      p_website: intelligence.companyInfo.website || null,
      p_linkedin_url: intelligence.companyInfo.linkedinUrl || null,
      p_description: intelligence.companyInfo.description || null,
      p_founded: intelligence.companyInfo.founded || null,
      p_headquarters: intelligence.companyInfo.headquarters || null,
      p_employees: intelligence.companyInfo.employees || null,
      p_industry: intelligence.companyInfo.industry || null,
      p_country: intelligence.companyInfo.country || null,
      p_is_it_supplier: intelligence.companyInfo.isItSupplier || null,
      p_crawl_results: intelligence.crawlResults,
      p_source: 'research',
      p_last_searched_by: user?.id || null,
      p_expires_at: new Date(Date.now() + CACHE_EXPIRY_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    };

    const { error } = await supabaseRpc.rpc('upsert_intelligence_cache', cacheEntry);

    if (error) {
      console.error('Error saving to cache:', error);
    }
  } catch (error) {
    console.error('Error saving to cache:', error);
  }
}

function determineIsItSupplier(
  isItCompany?: boolean,
  itClassification?: string,
  sector?: string,
  industry?: string,
  description?: string
): boolean {
  // Direct API indicator - most reliable
  if (isItCompany === true) {
    return true;
  }
  if (isItCompany === false) {
    return false;
  }

  // IT classification from API
  if (itClassification) {
    const classLower = itClassification.toLowerCase();
    if (classLower.includes('it') || classLower.includes('technology') || classLower.includes('software') || classLower.includes('cloud')) {
      return true;
    }
    if (classLower.includes('non-it') || classLower.includes('non it')) {
      return false;
    }
  }

  // Check sector if available
  if (sector) {
    const sectorLower = sector.toLowerCase();
    // IT/Tech sectors
    if (sectorLower.match(/\b(software|technology|it|cloud|devops|cybersecurity|data|ai|ml|web|digital|internet|telecom|saas)/i)) {
      return true;
    }
    // Non-IT sectors
    if (sectorLower.match(/\b(manufacturing|retail|real estate|agriculture|healthcare|finance|banking|insurance|logistics|construction|automotive|pharmaceutical|food|beverage|consumer goods|hospitality|entertainment)/i)) {
      return false;
    }
  }

  // Check industry keyword as fallback
  if (industry) {
    const industryLower = industry.toLowerCase();
    // IT/Tech keywords
    if (industryLower.match(/\b(software|technology|it|cloud|devops|cybersecurity|data|ai|ml|web|digital|internet|telecom|infrastructure|platform|solution|service|code|development|programming|engineer|application)/i)) {
      return true;
    }
    // Non-IT keywords
    if (industryLower.match(/\b(manufacturing|retail|distribution|agriculture|food|beverage|hospitality|hotel|restaurant|medical|hospital|pharmacy|legal|accounting|architecture|construction|real estate|property|consumer goods|entertainment|media|publishing|logistics|transportation|energy|oil|gas|mining)/i)) {
      return false;
    }
  }

  // Check description if available
  if (description) {
    const descLower = description.toLowerCase();
    // IT/Tech descriptions
    if (descLower.match(/\b(software|technology|it|cloud|devops|cybersecurity|ai|ml|programming|developer|engineer|saas|platform)/i)) {
      return true;
    }
    // Non-IT descriptions
    if (descLower.match(/\b(food|beverage|drink|water|consumer goods|retail|manufacturing|restaurant|hotel)/i)) {
      return false;
    }
  }

  // Default to false if uncertain
  return false;
}

export async function getCachedCompanySuggestions(query: string): Promise<string[]> {
  try {
    const normalized = normalizeCompanyName(query);
    const { data, error } = await supabaseRpc.rpc('search_cached_companies', {
      p_query: `%${normalized}%`,
      p_limit: 5,
    });

    if (error || !data || !Array.isArray(data)) return [];
    return data.map((d: { company_name: string }) => d.company_name);
  } catch (error) {
    return [];
  }
}

export function getInstantSuggestions(query: string): string[] {
  if (query.length < 2) return [];
  const lowerQuery = query.toLowerCase();
  return KNOWN_COMPANIES
    .filter((company) => company.toLowerCase().includes(lowerQuery))
    .slice(0, 5);
}

export async function getAutocompleteSuggestions(_query: string): Promise<string[]> {
  return [];
}

function cleanText(text?: string): string | undefined {
  if (!text) return undefined;

  // Handle empty strings or whitespace-only
  const trimmed = text.trim();
  if (trimmed.length === 0) return undefined;

  const cleaned = trimmed
    .replace(/\s+/g, ' ')
    .replace(/\n/g, ' ')
    .replace(/^[\s•·-]+|[\s•·-]+$/g, '');

  // Return undefined if cleaned text is empty or meaningless
  if (cleaned.length === 0 || cleaned === 'null' || cleaned === 'undefined') {
    return undefined;
  }

  return cleaned;
}

function normalizeEmployeeCount(text?: string): string | undefined {
  if (!text) return undefined;
  const cleaned = text.toLowerCase().trim();
  if (/^\d+[\s,.-]?\d*\s*(employees?|employés?|personnes?)?$/i.test(cleaned)) {
    return cleaned.replace(/employees?|employés?|personnes?/gi, '').trim();
  }
  const rangeMatch = cleaned.match(/(\d[\d,.-]*)\s*[-–to]+\s*(\d[\d,.-]*)/);
  if (rangeMatch) {
    return `${rangeMatch[1].replace(/,/g, ' ')} - ${rangeMatch[2].replace(/,/g, ' ')}`;
  }
  const numMatch = cleaned.match(/([\d,.-]+)/);
  if (numMatch) {
    return numMatch[1].replace(/,/g, ' ');
  }
  return cleanText(text);
}

function clampConfidence(value?: number): number {
  if (value === undefined || value === null || Number.isNaN(value)) return 0.6;
  return Math.min(1, Math.max(0, value));
}

function mapRawSourceToIntelligenceSource(source?: string): IntelligenceSource {
  if (!source) return 'manual';
  const normalized = source.toLowerCase();
  if (normalized.includes('linkedin')) return 'linkedin';
  if (normalized.includes('news') || normalized.includes('incident')) return 'news';
  if (normalized.includes('threat') || normalized.includes('security')) return 'threat_intel';
  if (normalized.includes('website') || normalized.includes('web') || normalized.includes('site')) return 'website';
  return 'manual';
}

function mapRawSourceToDataType(type?: string, fallback: IntelligenceDataType = 'company_info'): IntelligenceDataType {
  if (!type) return fallback;
  const normalized = type.toLowerCase();
  if (normalized.includes('security')) return 'security';
  if (normalized.includes('cert')) return 'certifications';
  if (normalized.includes('news') || normalized.includes('incident') || normalized.includes('threat')) return 'threat_intel';
  if (normalized.includes('financial')) return 'financial';
  if (normalized.includes('reference')) return 'references';
  return fallback;
}

function inferCompanySize(
  employeeCount?: string,
  companyName?: string,
  industry?: string,
  itClassification?: string
): CompanySize {
  // Known mega enterprises
  const megaEnterprises = [
    'Google', 'Microsoft', 'Amazon', 'Meta', 'Apple', 'Tesla', 'Nvidia',
    'Oracle', 'SAP', 'Salesforce', 'IBM', 'Intel', 'Cisco', 'Accenture',
    'Deloitte', 'PwC', 'EY', 'KPMG', 'McKinsey', 'BCG', 'Goldman Sachs',
    'JPMorgan', 'Uber', 'Airbnb', 'Netflix', 'Adobe', 'Stripe',
    'Walmart', 'Amazon', 'Facebook', 'YouTube', 'Twitter', 'LinkedIn',
    'PepsiCo', 'Coca-Cola', 'Nestle', 'Unilever', 'Procter & Gamble',
    'Cloudflare', 'Fastly', 'Akamai', 'Imperva', 'MongoDB', 'Snowflake'
  ];

  // Known large enterprises
  const largeEnterprises = [
    'LVMH', 'Hermès', 'Gucci', 'Siemens', 'Boehringer', 'Thales', 'Airbus',
    'Renault', 'Peugeot', 'BNP Paribas', 'Société Générale', 'Orange',
    'Deutsche Telekom', 'Vodafone', 'Telefonica', 'BT', 'Verizon', 'AT&T',
    'Target', 'Best Buy', 'Home Depot', 'Costco', 'Cisco', 'Dell', 'HP',
    'Qualcomm', 'AMD', 'Broadcom', 'Mastercard', 'Visa', 'AmEx',
    'Aquafina', 'Sprite', 'Fanta', 'Doritos', 'Lay\'s', 'Tropicana'
  ];

  const normalizedName = (companyName || '').toLowerCase();

  // Check if it's a known mega enterprise (→ Enterprise)
  for (const megaCorp of megaEnterprises) {
    if (normalizedName.includes(megaCorp.toLowerCase())) {
      return 'Enterprise';
    }
  }

  // Check if it's a known large enterprise (→ Large or Enterprise)
  for (const largeCorp of largeEnterprises) {
    if (normalizedName.includes(largeCorp.toLowerCase())) {
      return 'Large';
    }
  }

  // Parse employee count if available
  if (employeeCount) {
    const cleaned = employeeCount.toLowerCase().replace(/[^0-9-]/g, '').trim();
    const match = cleaned.match(/^(\d+)/);
    if (match) {
      const numEmployees = parseInt(match[1], 10);
      if (!isNaN(numEmployees)) {
        if (numEmployees >= 5000) {
          return 'Enterprise';
        }
        if (numEmployees >= 250) {
          return 'Large';
        }
        if (numEmployees >= 50) {
          return 'Medium';
        }
        if (numEmployees >= 10) {
          return 'Small';
        }
        if (numEmployees >= 1) {
          return 'Micro';
        }
      }
    }
  }

  // Infer from industry/service type heuristics
  const industryLower = (industry || '').toLowerCase();
  const itClassLower = (itClassification || '').toLowerCase();
  const description = industryLower + ' ' + itClassLower;

  // Enterprise-level services
  if (description.match(/cloud services|saas|enterprise software|data center|infrastructure/)) {
    return 'Enterprise';
  }

  // Large-scale operations
  if (description.match(/bank|insurance|telecom|manufacturing|airline|shipping|pharmaceutical|beverage|food|retail|consumer goods/)) {
    return 'Large';
  }

  // Cloud/DevOps/SaaS tend to be larger
  if (description.match(/kubernetes|devops|containers|distributed|scalable|microservices/)) {
    return 'Large';
  }

  // Fintech/Finance
  if (description.match(/fintech|payment|trading|investment|asset/)) {
    return 'Medium'; // Usually medium unless known mega corp
  }

  // Consulting/Professional Services
  if (description.match(/consulting|professional services|it services/)) {
    return 'Medium';
  }

  // Startups indicators
  if (description.match(/startup|early stage|seed|bootstrap|indie|solo/)) {
    return 'Small';
  }

  // Boutique/Niche services
  if (description.match(/boutique|niche|specialized/)) {
    return 'Small';
  }

  // Default to Small for unclear/unknown companies (safer than Medium)
  return 'Small';
}

function buildCompanyInfo(
  companyName: string,
  profile?: ResearchProfile,
  existingWebsite?: string,
  existingLinkedin?: string
): CompanyIntelligence['companyInfo'] {
  const basic = profile?.basic_info;
  const contact = profile?.contact;
  const social = profile?.social_media;

  // Extract website from contact section FIRST, then fallback to basic_info, then existing
  let website = existingWebsite || contact?.official_website || basic?.website || basic?.website_url;

  // Extract LinkedIn from social_media section FIRST, then fallback to basic_info, then existing
  let linkedinUrl = existingLinkedin || social?.linkedin || basic?.linkedin || basic?.linkedin_url;

  // Try to extract from raw_sources if still missing
  if ((!website || !linkedinUrl) && profile?.raw_sources) {
    for (const source of profile.raw_sources) {
      if (!website && source.url && (source.url.includes('www.') || source.url.startsWith('http'))) {
        // Only take URLs that look like company websites
        if (!source.url.includes('linkedin.com') && !source.url.includes('facebook.com') &&
          !source.url.includes('twitter.com') && !source.url.includes('wikipedia')) {
          website = source.url;
        }
      }
      if (!linkedinUrl && source.url && source.url.includes('linkedin.com')) {
        linkedinUrl = source.url;
      }
    }
  }

  // Extract industry/sector (they represent the same concept: line of business)
  let industry: string | undefined;
  const industryField = cleanText(basic?.industry);
  const sectorField = cleanText(basic?.sector);

  // Use industry or sector (prefer industry, but combine if both available)
  if (industryField && sectorField && industryField !== sectorField) {
    industry = `${industryField} / ${sectorField}`;
  } else {
    industry = industryField || sectorField;
  }

  // Infer company size based on employee count and service type
  const companySize = inferCompanySize(
    basic?.employee_count || basic?.employees,  // Try both field names
    companyName,
    industry,
    typeof basic?.it_classification === 'string' ? basic.it_classification : undefined
  );

  // Determine if IT supplier based on API data
  const isItSupplier = determineIsItSupplier(
    basic?.is_it_company,
    typeof basic?.it_classification === 'string' ? basic.it_classification : undefined,
    typeof basic?.sector === 'string' ? basic.sector : undefined,
    industry,
    basic?.description
  );

  const info = {
    name: basic?.name || companyName,
    website: website,
    linkedinUrl: linkedinUrl,
    description: cleanText(basic?.description),
    founded: cleanText(basic?.founded),
    headquarters: cleanText(basic?.headquarters),
    employees: normalizeEmployeeCount(basic?.employee_count || basic?.employees),
    industry: industry,
    country: cleanText(basic?.country) || null,
    companySize: companySize,
    isItSupplier: isItSupplier,
  };

  return info;
}

function mapProfileToCrawlResults(profile: ResearchProfile | undefined, companyName: string, companySize?: CompanySize, country?: string, isItSupplier?: boolean): CrawlResult[] {
  const timestamp = new Date().toISOString();
  const results: CrawlResult[] = [];
  const basic = profile?.basic_info;

  // Document company country detection
  if (country) {
    results.push({
      source: 'website',
      dataType: 'company_info',
      title: `Location: ${country}`,
      content: `${companyName} is located in ${country} according to API data`,
      confidenceScore: 0.95,
      foundAt: timestamp,
    });
  }

  // Document IT/Non-IT classification
  if (isItSupplier !== undefined) {
    const classification = isItSupplier ? 'IT/Technology Company' : 'Non-IT Company';
    const reasonText = isItSupplier
      ? `${companyName} is classified as an IT/Technology supplier based on sector, industry keywords, and service classification`
      : `${companyName} is classified as a Non-IT supplier based on sector and industry keywords`;

    results.push({
      source: 'website',
      dataType: 'company_info',
      title: `Service Type: ${classification}`,
      content: reasonText,
      confidenceScore: isItSupplier ? 0.8 : 0.75,
      foundAt: timestamp,
    });
  }

  // Add inferred company size
  if (companySize) {
    const sizeDescriptions: Record<CompanySize, string> = {
      'Micro': '1-9 employees - Micro/Freelance level',
      'Small': '10-49 employees - Small business/startup',
      'Medium': '50-249 employees - Medium-sized company',
      'Large': '250-4999 employees - Large enterprise',
      'Enterprise': '5000+ employees - Major enterprise'
    };
    results.push({
      source: 'website',
      dataType: 'company_info',
      title: `Company Size Classification: ${companySize}`,
      content: `${companyName} is classified as ${companySize} (${sizeDescriptions[companySize]})`,
      confidenceScore: 0.75,
      foundAt: timestamp,
    });
  }

  if (basic) {
    const formattedEmployees = normalizeEmployeeCount(basic.employees || basic.employee_count);
    const sector = basic.sector || basic.industry;
    const summaryParts = [
      basic.description,
      sector ? `Sector: ${sector}` : undefined,
      formattedEmployees ? `Estimated headcount: ${formattedEmployees}` : undefined,
      basic.founded ? `Founded in ${basic.founded}` : undefined,
      basic.headquarters ? `Headquarters: ${basic.headquarters}` : undefined,
      basic.it_classification ? `IT classification: ${basic.it_classification}` : undefined,
    ].filter(Boolean);

    results.push({
      source: 'website',
      dataType: 'company_info',
      title: `Profile of ${companyName}`,
      content: summaryParts.length > 0 ? summaryParts.join(' • ') : `Basic information provided by the agent for ${companyName}`,
      confidenceScore: 0.8,
      foundAt: timestamp,
    });

    // Document sub-services if available
    if (basic.sub_services && Array.isArray(basic.sub_services) && basic.sub_services.length > 0) {
      // Filter out noisy/irrelevant entries and clean up
      const cleanServices = basic.sub_services
        .filter((s: string) => s && s.length > 3 && s.length < 100 && !s.includes('\n'))
        .slice(0, 15);

      if (cleanServices.length > 0) {
        results.push({
          source: 'website',
          dataType: 'company_info',
          title: `Services & Products`,
          content: `Services offered by ${companyName}: ${cleanServices.join(', ')}`,
          confidenceScore: 0.75,
          foundAt: timestamp,
        });
      }
    }
  }

  // Map security compliance certifications
  const compliance = profile?.security_compliance;
  if (compliance && typeof compliance === "object") {
    // ISO certifications (now as objects with status)
    const isoCerts = ['iso_27001', 'iso_27017', 'iso_27018', 'iso_9001', 'iso_14001', 'iso_22301'] as const;
    isoCerts.forEach(key => {
      const cert = compliance[key];
      // Handle both object format (new API) and boolean format (legacy)
      if (cert && typeof cert === 'object' && (cert.status || cert.name)) {
        const status = cert.status || 'Certified';
        const certBody = cert.certification_body ? ` (${cert.certification_body})` : '';
        const expiry = cert.expiry_date ? ` - Expires: ${cert.expiry_date}` : '';
        results.push({
          source: "website", dataType: "certifications",
          title: `${key.toUpperCase().replace('_', ' ')}`,
          content: `${companyName} - ${key.toUpperCase().replace('_', ' ')}: ${status}${certBody}${expiry}`,
          confidenceScore: 0.85, foundAt: timestamp,
        });
      }
    });

    // Boolean certifications
    const boolCerts = ['soc2_type1', 'soc2_type2', 'soc1', 'pci_dss', 'hipaa_compliant', 'gdpr_compliant', 'fedramp'] as const;
    boolCerts.forEach(key => {
      if (compliance[key] === true) {
        const displayName = key.replace(/_/g, ' ').replace('type', 'Type ').toUpperCase();
        results.push({
          source: "website", dataType: "certifications",
          title: `Cert: ${displayName}`,
          content: `${companyName} is ${displayName} compliant/certified`,
          confidenceScore: 0.8, foundAt: timestamp,
        });
      }
    });

    // Other certifications
    if (Array.isArray(compliance.other_certifications)) {
      compliance.other_certifications.forEach((cert: string) => {
        if (cert && cert.trim()) {
          results.push({
            source: "website", dataType: "certifications",
            title: `Cert: ${cert}`,
            content: `${companyName} holds ${cert} certification`,
            confidenceScore: 0.75, foundAt: timestamp
          });
        }
      });
    }

    // Security page and trust center
    if (compliance.has_security_page && compliance.security_page_url) {
      results.push({
        source: "website", dataType: "security",
        title: "Security Page Available",
        content: `${companyName} has a dedicated security page: ${compliance.security_page_url}`,
        confidenceScore: 0.9, foundAt: timestamp,
      });
    }

    if (compliance.has_trust_center && compliance.trust_center_url) {
      results.push({
        source: "website", dataType: "security",
        title: "Trust Center Available",
        content: `${companyName} has a trust center: ${compliance.trust_center_url}`,
        confidenceScore: 0.9, foundAt: timestamp,
      });
    }

    if (compliance.has_bug_bounty) {
      results.push({
        source: "website", dataType: "security",
        title: "Bug Bounty Program",
        content: `${companyName} operates a bug bounty program${compliance.bug_bounty_url ? `: ${compliance.bug_bounty_url}` : ''}`,
        confidenceScore: 0.85, foundAt: timestamp,
      });
    }
  }

  // Map security incidents
  const incidents = profile?.security_incidents;
  if (incidents && typeof incidents === "object") {
    // Overall breach count
    if (incidents.breach_count && incidents.breach_count > 0) {
      results.push({
        source: "news", dataType: "threat_intel",
        title: `${incidents.breach_count} Data Breach(es)`,
        content: `${companyName} has had ${incidents.breach_count} recorded data breach(es)${incidents.last_breach_date ? `. Most recent: ${incidents.last_breach_date}` : ''}`,
        confidenceScore: 0.85, foundAt: timestamp,
      });
    }

    // Individual data breaches with details
    if (incidents.data_breaches && Array.isArray(incidents.data_breaches)) {
      incidents.data_breaches.slice(0, 5).forEach((breach: ResearchDataBreach, idx: number) => {
        if (breach.description || breach.date) {
          const severity = breach.severity ? ` [${breach.severity}]` : '';
          const records = breach.records_affected ? ` - ${breach.records_affected} affected` : '';
          const dataTypes = breach.data_types_exposed?.length ? ` - Data exposed: ${breach.data_types_exposed.join(', ')}` : '';

          results.push({
            source: "news", dataType: "threat_intel",
            title: `Breach ${idx + 1}${severity}: ${breach.date || 'Unknown date'}`,
            content: `${breach.description?.substring(0, 300) || 'Data breach incident'}${records}${dataTypes}`,
            confidenceScore: breach.severity === 'Critical' ? 0.95 : 0.8,
            foundAt: timestamp,
            url: breach.source_url,
          });
        }
      });
    }

    // CVE vulnerabilities
    if (incidents.cve_count && incidents.cve_count > 0) {
      results.push({
        source: "threat_intel", dataType: "threat_intel",
        title: `${incidents.cve_count} CVE(s) Found`,
        content: `${companyName} products have ${incidents.cve_count} known CVE vulnerabilities${incidents.critical_cve_count ? `, ${incidents.critical_cve_count} critical` : ''}`,
        confidenceScore: 0.9, foundAt: timestamp,
      });
    }

    // Ransomware history
    if (incidents.ransomware_history === true) {
      results.push({
        source: "threat_intel", dataType: "threat_intel",
        title: "Ransomware History",
        content: `${companyName} has a recorded history of ransomware incidents`,
        confidenceScore: 0.85, foundAt: timestamp,
      });
    }
  }

  // Map overall risk indicators
  const riskIndicators = profile?.overall_risk_indicators;
  if (riskIndicators && Array.isArray(riskIndicators) && riskIndicators.length > 0) {
    riskIndicators.forEach((indicator: ResearchRiskIndicator) => {
      if (indicator.indicator || indicator.details) {
        results.push({
          source: "threat_intel", dataType: "threat_intel",
          title: `Risk: ${indicator.category || 'General'}`,
          content: `${indicator.indicator || indicator.details}${indicator.severity ? ` (Severity: ${indicator.severity})` : ''}`,
          confidenceScore: indicator.severity === 'High' || indicator.severity === 'Critical' ? 0.9 : 0.7,
          foundAt: timestamp,
        });
      }
    });
  }

  const rawSources = Array.isArray(profile?.raw_sources) ? profile.raw_sources : [];
  rawSources.forEach((raw) => {
    const contentParts = [raw.snippet, raw.data, raw.url].filter(Boolean);
    const content = contentParts.join(' — ');
    if (!content) return;

    results.push({
      source: mapRawSourceToIntelligenceSource(raw.source),
      dataType: mapRawSourceToDataType(raw.type),
      title: raw.title || raw.url || 'External source',
      content,
      confidenceScore: clampConfidence(raw.confidence ?? 0.6),
      foundAt: timestamp,
    });
  });

  if (results.length === 0) {
    results.push({
      source: 'manual',
      dataType: 'company_info',
      title: 'Search recorded',
      content: `No detailed information was returned for ${companyName}.`,
      confidenceScore: 0.35,
      foundAt: timestamp,
    });
  }

  return results;
}

async function fetchResearchResponse(
  companyName: string,
  onProgress?: (stage: string, progress: number) => void,
): Promise<ResearchResponse> {
  // Try AI OSINT Edge Function first
  try {
    onProgress?.('AI research in progress...', 20);
    const { data: edgeData, error: edgeError } = await supabase.functions.invoke('research-supplier', {
      body: { companyName }
    });

    if (!edgeError && edgeData && edgeData.basic_info) {
      onProgress?.('Analyzing AI results...', 80);
      return {
        company: companyName,
        completed_at: new Date().toISOString(),
        profile: edgeData as unknown as ResearchProfile,
      };
    }
    
    console.warn('[ResearchAPI] Edge function returned no valid data or error:', edgeError);
  } catch (err) {
    console.warn('[ResearchAPI] Edge function call failed:', err);
  }

  // Check if an external Research API is configured explicitly
  const hasExternalApi = RESEARCH_API_URL.length > 0;

  // If external API is explicitly configured, try it first (useful for self-hosted setups)
  if (hasExternalApi) {
    try {
      const endpoint = import.meta.env.DEV ? '/research' : `${RESEARCH_API_URL}/research`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ company: companyName }),
      });

      if (response.ok) {
        const data: ResearchResponse = await response.json();
        return data;
      }
      console.warn('[ResearchAPI] External API returned', response.status, '- falling back to built-in scraper');
    } catch (err) {
      console.warn('[ResearchAPI] External API unreachable - using built-in scraper:', err);
    }
  }

  // Use built-in web scraper (works everywhere: dev, Vercel, etc.)
  const scraped = await scrapeCompanyIntelligence(companyName, onProgress);

  // Map ScrapedResponse → ResearchResponse (same shape)
  return {
    company: scraped.company,
    completed_at: scraped.completed_at,
    profile: scraped.profile as unknown as ResearchProfile,
  };
}

export function isResearchApiConfigured(): boolean {
  // Built-in web scraper is always available — no external dependency needed
  return true;
}

export async function gatherCompanyIntelligence(
  companyName: string,
  existingWebsite?: string,
  existingLinkedin?: string,
  onProgress?: (stage: string, progress: number) => void
): Promise<CompanyIntelligence> {
  onProgress?.('Checking cache...', 5);
  const cached = await getCachedIntelligence(companyName);
  if (cached) {
    onProgress?.('Data found in cache!', 100);
    return cached;
  }

  onProgress?.('Launching intelligent scraper...', 10);

  try {
    let researchResponse = await fetchResearchResponse(companyName, onProgress);
    onProgress?.('Transforming data...', 85);

    let profile = researchResponse.profile;
    let companyInfo = buildCompanyInfo(companyName, profile, existingWebsite, existingLinkedin);

    const primaryCandidate = companyInfo.name || profile?.basic_info?.name;
    const isPrimaryMatch = isLikelyCompanyMatch(companyName, primaryCandidate);

    if (!isPrimaryMatch) {
      onProgress?.('Verifying match...', 90);
      // Retry with a stricter query to reduce homonym mixups.
      researchResponse = await fetchResearchResponse(`${companyName} official company`, onProgress);
      profile = researchResponse.profile;
      companyInfo = buildCompanyInfo(companyName, profile, existingWebsite, existingLinkedin);
    }

    const finalCandidate = companyInfo.name || profile?.basic_info?.name;
    const isFinalMatch = isLikelyCompanyMatch(companyName, finalCandidate);

    if (!isFinalMatch) {
      const safeIntelligence: CompanyIntelligence = {
        companyInfo: {
          name: companyName,
          website: existingWebsite,
          linkedinUrl: existingLinkedin,
          isItSupplier: undefined,
        },
        crawlResults: [buildVerificationWarning(companyName)],
        rawData: { researchResponse },
        fromCache: false,
      };
      await saveToCache(companyName, safeIntelligence);
      onProgress?.('Done (verification required)', 100);
      return safeIntelligence;
    }

    companyInfo = {
      ...companyInfo,
      name: companyName,
    };

    const intelligence: CompanyIntelligence = {
      companyInfo: companyInfo,
      crawlResults: mapProfileToCrawlResults(profile, companyName, companyInfo.companySize, companyInfo.country, companyInfo.isItSupplier),
      rawData: { researchResponse },
      fromCache: false,
    };

    await saveToCache(companyName, intelligence);
    onProgress?.('Done', 100);
    return intelligence;
  } catch (error) {
    console.error('Error gathering intelligence:', error);
    onProgress?.('Error during research', 100);
    throw error;
  }
}
