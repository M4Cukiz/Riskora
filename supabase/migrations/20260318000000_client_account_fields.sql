-- Add new columns to clients table for client accounts
ALTER TABLE public.clients
ADD COLUMN IF NOT EXISTS auth_user_id UUID REFERENCES auth.users(id),
ADD COLUMN IF NOT EXISTS max_evaluations INTEGER DEFAULT 10;

-- RLS policies for clients to view their own data
-- Note: existing policies likely allow consultants to view clients. 
-- We add one specifically for the client user.
CREATE POLICY "Clients can view their own record"
ON public.clients
FOR SELECT
USING (auth.uid() = auth_user_id);

CREATE POLICY "Clients can update their own record"
ON public.clients
FOR UPDATE
USING (auth.uid() = auth_user_id);
