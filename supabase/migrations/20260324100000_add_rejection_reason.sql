-- Add rejection_reason column to client_requests
ALTER TABLE public.client_requests
ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
