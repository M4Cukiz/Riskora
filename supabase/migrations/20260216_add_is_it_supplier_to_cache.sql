-- Add is_it_supplier field to supplier intelligence cache
-- This field stores the automatically detected IT supplier status

ALTER TABLE supplier_intelligence_cache
ADD COLUMN IF NOT EXISTS is_it_supplier BOOLEAN DEFAULT NULL;

-- Add comment to explain the field
COMMENT ON COLUMN supplier_intelligence_cache.is_it_supplier IS 'Automatically determined if supplier is an IT/Technology company (true), Non-IT company (false), or unknown (null)';

-- Update the upsert function to handle the new field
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
  p_is_it_supplier BOOLEAN DEFAULT NULL,
  p_crawl_results JSONB DEFAULT '[]'::jsonb,
  p_source TEXT DEFAULT 'research',
  p_last_searched_by UUID DEFAULT NULL,
  p_expires_at TIMESTAMPTZ DEFAULT (now() + INTERVAL '90 days')
) RETURNS void AS $$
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
    is_it_supplier,
    crawl_results,
    source,
    last_searched_by,
    expires_at
  )
  VALUES (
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
    p_is_it_supplier,
    p_crawl_results,
    p_source,
    p_last_searched_by,
    p_expires_at
  )
  ON CONFLICT (company_name_normalized)
  DO UPDATE SET
    website = COALESCE(EXCLUDED.website, supplier_intelligence_cache.website),
    linkedin_url = COALESCE(EXCLUDED.linkedin_url, supplier_intelligence_cache.linkedin_url),
    description = COALESCE(EXCLUDED.description, supplier_intelligence_cache.description),
    founded = COALESCE(EXCLUDED.founded, supplier_intelligence_cache.founded),
    headquarters = COALESCE(EXCLUDED.headquarters, supplier_intelligence_cache.headquarters),
    employees = COALESCE(EXCLUDED.employees, supplier_intelligence_cache.employees),
    industry = COALESCE(EXCLUDED.industry, supplier_intelligence_cache.industry),
    country = COALESCE(EXCLUDED.country, supplier_intelligence_cache.country),
    is_it_supplier = COALESCE(EXCLUDED.is_it_supplier, supplier_intelligence_cache.is_it_supplier),
    crawl_results = COALESCE(EXCLUDED.crawl_results, supplier_intelligence_cache.crawl_results),
    source = EXCLUDED.source,
    last_searched_by = COALESCE(EXCLUDED.last_searched_by, supplier_intelligence_cache.last_searched_by),
    expires_at = EXCLUDED.expires_at,
    search_count = supplier_intelligence_cache.search_count + 1,
    last_searched_at = now()
  WHERE supplier_intelligence_cache.expires_at > now();
END;
$$ LANGUAGE plpgsql;
