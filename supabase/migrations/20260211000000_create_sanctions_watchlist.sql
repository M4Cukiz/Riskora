-- Create sanctions watchlist table
CREATE TABLE public.sanctions_watchlist (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    source TEXT NOT NULL, -- OFAC_SDN, EU_FSF, UN_Consolidated, WorldBank_Debarred
    list_type TEXT NOT NULL, -- sanctions, debarment
    name TEXT NOT NULL,
    name_normalized TEXT NOT NULL, -- For fuzzy matching
    country TEXT,
    entity_type TEXT, -- individual, vessel, aircraft, Entity, etc.
    program TEXT, -- RUSSIA-EO14024, SDGT, IRAN, etc.
    raw_id TEXT,
    metadata JSONB, -- Store additional flexible data
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create screening results table to track all screening activities
CREATE TABLE public.screening_results (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    entity_id UUID NOT NULL, -- supplier_id or client_id
    entity_type TEXT NOT NULL, -- 'supplier' or 'client'
    entity_name TEXT NOT NULL,
    screened_by UUID REFERENCES auth.users(id),
    screening_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    match_found BOOLEAN NOT NULL DEFAULT false,
    risk_level TEXT, -- 'critical', 'high', 'medium', 'low', 'clear'
    matches JSONB, -- Array of matched records
    false_positive BOOLEAN DEFAULT false,
    reviewed BOOLEAN DEFAULT false,
    reviewed_by UUID REFERENCES auth.users(id),
    reviewed_at TIMESTAMP WITH TIME ZONE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create adverse media table for ongoing monitoring
CREATE TABLE public.adverse_media (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    entity_id UUID NOT NULL,
    entity_type TEXT NOT NULL,
    entity_name TEXT NOT NULL,
    source_url TEXT,
    headline TEXT NOT NULL,
    content TEXT,
    severity TEXT, -- 'critical', 'high', 'medium', 'low'
    published_at TIMESTAMP WITH TIME ZONE,
    detected_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    resolved BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable pg_trgm extension for fuzzy matching (must be before creating GIN index)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Create indexes for performance
CREATE INDEX idx_sanctions_name_normalized ON public.sanctions_watchlist USING gin(name_normalized gin_trgm_ops);
CREATE INDEX idx_sanctions_name ON public.sanctions_watchlist(name);
CREATE INDEX idx_sanctions_source ON public.sanctions_watchlist(source);
CREATE INDEX idx_sanctions_program ON public.sanctions_watchlist(program);
CREATE INDEX idx_sanctions_country ON public.sanctions_watchlist(country);
CREATE INDEX idx_sanctions_list_type ON public.sanctions_watchlist(list_type);

CREATE INDEX idx_screening_entity ON public.screening_results(entity_id, entity_type);
CREATE INDEX idx_screening_date ON public.screening_results(screening_date DESC);
CREATE INDEX idx_screening_match_found ON public.screening_results(match_found);
CREATE INDEX idx_screening_reviewed ON public.screening_results(reviewed);

CREATE INDEX idx_adverse_media_entity ON public.adverse_media(entity_id, entity_type);
CREATE INDEX idx_adverse_media_resolved ON public.adverse_media(resolved);

-- Enable RLS
ALTER TABLE public.sanctions_watchlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.screening_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adverse_media ENABLE ROW LEVEL SECURITY;

-- RLS policies for sanctions_watchlist (read-only for all authenticated users)
CREATE POLICY "Authenticated users can view sanctions watchlist"
ON public.sanctions_watchlist FOR SELECT
TO authenticated
USING (true);

-- RLS policies for screening_results
CREATE POLICY "Users can view screening results for their clients"
ON public.screening_results FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.suppliers s
        INNER JOIN public.clients c ON s.client_id = c.id
        WHERE (screening_results.entity_id = s.id AND screening_results.entity_type = 'supplier')
           OR (screening_results.entity_id = c.id AND screening_results.entity_type = 'client')
    )
);

CREATE POLICY "Users can insert screening results"
ON public.screening_results FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = screened_by);

CREATE POLICY "Users can update their screening results"
ON public.screening_results FOR UPDATE
TO authenticated
USING (auth.uid() = screened_by OR auth.uid() = reviewed_by);

-- RLS policies for adverse_media
CREATE POLICY "Users can view adverse media for their entities"
ON public.adverse_media FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.suppliers s
        INNER JOIN public.clients c ON s.client_id = c.id
        WHERE (adverse_media.entity_id = s.id AND adverse_media.entity_type = 'supplier')
           OR (adverse_media.entity_id = c.id AND adverse_media.entity_type = 'client')
    )
);

-- Create function for fuzzy name matching
CREATE OR REPLACE FUNCTION public.fuzzy_match_sanctions(
    search_name TEXT,
    threshold REAL DEFAULT 0.3
)
RETURNS TABLE (
    id UUID,
    name TEXT,
    name_normalized TEXT,
    source TEXT,
    list_type TEXT,
    program TEXT,
    country TEXT,
    entity_type TEXT,
    similarity_score REAL
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        sw.id,
        sw.name,
        sw.name_normalized,
        sw.source,
        sw.list_type,
        sw.program,
        sw.country,
        sw.entity_type,
        similarity(sw.name_normalized, lower(search_name)) as sim_score
    FROM public.sanctions_watchlist sw
    WHERE similarity(sw.name_normalized, lower(search_name)) > threshold
    ORDER BY sim_score DESC
    LIMIT 50;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to normalize names for matching
CREATE OR REPLACE FUNCTION public.normalize_name(input_name TEXT)
RETURNS TEXT AS $$
BEGIN
    RETURN regexp_replace(
        regexp_replace(
            regexp_replace(
                lower(trim(input_name)),
                '[,.\-]', ' ', 'g'
            ),
            '\s+', ' ', 'g'
        ),
        '(inc|ltd|llc|corp|corporation|limited|gmbh|s\.?a\.?|co\.?)', '', 'gi'
    );
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Create trigger to update timestamps
CREATE TRIGGER update_sanctions_watchlist_updated_at
BEFORE UPDATE ON public.sanctions_watchlist
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to log screening activity
CREATE OR REPLACE FUNCTION public.log_screening(
    p_entity_id UUID,
    p_entity_type TEXT,
    p_entity_name TEXT,
    p_matches JSONB DEFAULT '[]'::jsonb
)
RETURNS UUID AS $$
DECLARE
    v_screening_id UUID;
    v_match_found BOOLEAN;
    v_risk_level TEXT;
BEGIN
    -- Determine match status and risk level
    v_match_found := jsonb_array_length(p_matches) > 0;
    
    IF v_match_found THEN
        -- Determine risk level based on program type
        IF p_matches::text ~* '(SDGT|NPWMD|Al-Qaida|DPRK|IRAN)' THEN
            v_risk_level := 'critical';
        ELSIF p_matches::text ~* '(RUSSIA-EO14024|GLOMAG|TCO)' THEN
            v_risk_level := 'high';
        ELSE
            v_risk_level := 'medium';
        END IF;
    ELSE
        v_risk_level := 'clear';
    END IF;
    
    -- Insert screening result
    INSERT INTO public.screening_results (
        entity_id,
        entity_type,
        entity_name,
        screened_by,
        match_found,
        risk_level,
        matches
    ) VALUES (
        p_entity_id,
        p_entity_type,
        p_entity_name,
        auth.uid(),
        v_match_found,
        v_risk_level,
        p_matches
    )
    RETURNING id INTO v_screening_id;
    
    RETURN v_screening_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant permissions
GRANT SELECT ON public.sanctions_watchlist TO authenticated;
GRANT ALL ON public.screening_results TO authenticated;
GRANT ALL ON public.adverse_media TO authenticated;
