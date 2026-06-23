-- Create client_requests table
CREATE TABLE IF NOT EXISTS public.client_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_name TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    contact_email TEXT NOT NULL,
    service_type TEXT NOT NULL,
    estimated_suppliers INTEGER,
    additional_notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add new columns to clients table
ALTER TABLE public.clients 
ADD COLUMN IF NOT EXISTS service_scenario TEXT CHECK (service_scenario IN ('full_managed', 'assisted')),
ADD COLUMN IF NOT EXISTS assigned_consultant_id UUID REFERENCES auth.users(id);

-- Enable RLS on client_requests
ALTER TABLE public.client_requests ENABLE ROW LEVEL SECURITY;

-- RLS policies for client_requests
CREATE POLICY "Public can submit client requests"
ON public.client_requests
FOR INSERT
WITH CHECK (true);

CREATE POLICY "Admins can view all client requests"
ON public.client_requests
FOR SELECT
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update client requests"
ON public.client_requests
FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'));

-- Update existing clients policies to allow assigned consultants to view/manage
-- Note: Existing policies use 'consultant_id'. We should decide if 'consultant_id' 
-- is the owner and 'assigned_consultant_id' is an additional one, or if they are the same.
-- Given the prompt, 'consultant_id' seems to be the one responsible.
-- I'll stick with the existing 'consultant_id' for now but ensure admins can also see everything if needed.

-- Trigger for updated_at on client_requests
CREATE TRIGGER update_client_requests_updated_at
BEFORE UPDATE ON public.client_requests
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
