-- Supplier Intelligence Cache
-- Stores gathered intelligence about companies to avoid redundant API calls
-- and build a shared knowledge base across consultants

CREATE TABLE IF NOT EXISTS supplier_intelligence_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Company identification (normalized for matching)
  company_name TEXT NOT NULL,
  company_name_normalized TEXT NOT NULL, -- lowercase, trimmed, for matching
  
  -- Gathered information
  website TEXT,
  linkedin_url TEXT,
  description TEXT,
  founded TEXT,
  headquarters TEXT,
  employees TEXT,
  industry TEXT,
  country TEXT,
  
  -- Raw crawl results stored as JSONB
  crawl_results JSONB DEFAULT '[]'::jsonb,
  
  -- Metadata
  source TEXT DEFAULT 'serpapi', -- 'serpapi', 'manual', 'import'
  confidence_score DECIMAL(3,2) DEFAULT 0.8,
  
  -- Usage tracking
  search_count INTEGER DEFAULT 1,
  last_searched_at TIMESTAMPTZ DEFAULT now(),
  last_searched_by UUID REFERENCES auth.users(id),
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ DEFAULT (now() + INTERVAL '90 days'), -- Cache expires after 90 days
  
  -- Unique constraint on normalized name
  CONSTRAINT unique_company_name UNIQUE (company_name_normalized)
);

-- Index for fast lookups
CREATE INDEX idx_supplier_cache_name_normalized ON supplier_intelligence_cache(company_name_normalized);
CREATE INDEX idx_supplier_cache_industry ON supplier_intelligence_cache(industry);
CREATE INDEX idx_supplier_cache_country ON supplier_intelligence_cache(country);

-- Enable RLS
ALTER TABLE supplier_intelligence_cache ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read the cache (shared knowledge base)
CREATE POLICY "All users can read supplier cache"
  ON supplier_intelligence_cache
  FOR SELECT
  TO authenticated
  USING (true);

-- All authenticated users can insert new cache entries
CREATE POLICY "All users can insert supplier cache"
  ON supplier_intelligence_cache
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- All authenticated users can update cache entries (to increment search_count)
CREATE POLICY "All users can update supplier cache"
  ON supplier_intelligence_cache
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Function to update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_supplier_cache_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update timestamp
CREATE TRIGGER trigger_update_supplier_cache_timestamp
  BEFORE UPDATE ON supplier_intelligence_cache
  FOR EACH ROW
  EXECUTE FUNCTION update_supplier_cache_timestamp();

-- Function to normalize company names for matching
CREATE OR REPLACE FUNCTION normalize_company_name(name TEXT)
RETURNS TEXT AS $$
BEGIN
  RETURN lower(trim(
    regexp_replace(
      regexp_replace(name, '\s+', ' ', 'g'), -- Multiple spaces to single
      '[^a-zA-Z0-9àâäéèêëïîôùûüÿçœæ\s]', '', 'g' -- Remove special chars except accents
    )
  ));
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Comment on table
COMMENT ON TABLE supplier_intelligence_cache IS 'Cached intelligence about suppliers gathered from web searches. Shared across all consultants to build a knowledge base and reduce API calls.';

-- RPC function: Get cached intelligence by normalized name
CREATE OR REPLACE FUNCTION get_cached_intelligence(p_normalized_name TEXT)
RETURNS TABLE (
  id UUID,
  company_name TEXT,
  company_name_normalized TEXT,
  website TEXT,
  linkedin_url TEXT,
  description TEXT,
  founded TEXT,
  headquarters TEXT,
  employees TEXT,
  industry TEXT,
  country TEXT,
  crawl_results JSONB,
  source TEXT,
  search_count INTEGER,
  last_searched_at TIMESTAMPTZ,
  last_searched_by UUID,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    c.id,
    c.company_name,
    c.company_name_normalized,
    c.website,
    c.linkedin_url,
    c.description,
    c.founded,
    c.headquarters,
    c.employees,
    c.industry,
    c.country,
    c.crawl_results,
    c.source,
    c.search_count,
    c.last_searched_at,
    c.last_searched_by,
    c.expires_at,
    c.created_at,
    c.updated_at
  FROM supplier_intelligence_cache c
  WHERE c.company_name_normalized = p_normalized_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RPC function: Increment search count
CREATE OR REPLACE FUNCTION increment_cache_search_count(p_cache_id UUID, p_user_id UUID DEFAULT NULL)
RETURNS VOID AS $$
BEGIN
  UPDATE supplier_intelligence_cache
  SET 
    search_count = search_count + 1,
    last_searched_at = now(),
    last_searched_by = COALESCE(p_user_id, last_searched_by)
  WHERE id = p_cache_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RPC function: Upsert intelligence cache entry
CREATE OR REPLACE FUNCTION upsert_intelligence_cache(
  p_company_name TEXT,
  p_company_name_normalized TEXT,
  p_website TEXT DEFAULT NULL,
  p_linkedin_url TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_founded TEXT DEFAULT NULL,
  p_headquarters TEXT DEFAULT NULL,
  p_employees TEXT DEFAULT NULL,
  p_industry TEXT DEFAULT NULL,
  p_country TEXT DEFAULT NULL,
  p_crawl_results JSONB DEFAULT '[]'::jsonb,
  p_source TEXT DEFAULT 'serpapi',
  p_last_searched_by UUID DEFAULT NULL,
  p_expires_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
  INSERT INTO supplier_intelligence_cache (
    company_name,
    company_name_normalized,
    website,
    linkedin_url,
    description,
    founded,
    headquarters,
    employees,
    industry,
    country,
    crawl_results,
    source,
    last_searched_by,
    expires_at
  ) VALUES (
    p_company_name,
    p_company_name_normalized,
    p_website,
    p_linkedin_url,
    p_description,
    p_founded,
    p_headquarters,
    p_employees,
    p_industry,
    p_country,
    p_crawl_results,
    p_source,
    p_last_searched_by,
    COALESCE(p_expires_at, now() + INTERVAL '90 days')
  )
  ON CONFLICT (company_name_normalized) DO UPDATE SET
    company_name = EXCLUDED.company_name,
    website = COALESCE(EXCLUDED.website, supplier_intelligence_cache.website),
    linkedin_url = COALESCE(EXCLUDED.linkedin_url, supplier_intelligence_cache.linkedin_url),
    description = COALESCE(EXCLUDED.description, supplier_intelligence_cache.description),
    founded = COALESCE(EXCLUDED.founded, supplier_intelligence_cache.founded),
    headquarters = COALESCE(EXCLUDED.headquarters, supplier_intelligence_cache.headquarters),
    employees = COALESCE(EXCLUDED.employees, supplier_intelligence_cache.employees),
    industry = COALESCE(EXCLUDED.industry, supplier_intelligence_cache.industry),
    country = COALESCE(EXCLUDED.country, supplier_intelligence_cache.country),
    crawl_results = EXCLUDED.crawl_results,
    source = EXCLUDED.source,
    search_count = supplier_intelligence_cache.search_count + 1,
    last_searched_at = now(),
    last_searched_by = COALESCE(EXCLUDED.last_searched_by, supplier_intelligence_cache.last_searched_by),
    expires_at = COALESCE(EXCLUDED.expires_at, now() + INTERVAL '90 days'),
    updated_at = now();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RPC function: Search cached companies for autocomplete
CREATE OR REPLACE FUNCTION search_cached_companies(p_query TEXT, p_limit INTEGER DEFAULT 5)
RETURNS TABLE (company_name TEXT) AS $$
BEGIN
  RETURN QUERY
  SELECT c.company_name
  FROM supplier_intelligence_cache c
  WHERE c.company_name_normalized ILIKE p_query
    AND c.expires_at > now()
  ORDER BY c.search_count DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
