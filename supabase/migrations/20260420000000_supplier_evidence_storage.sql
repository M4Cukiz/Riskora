-- Create supplier-evidence storage bucket for questionnaire file uploads.
-- Suppliers upload without authentication (anon), clients/consultants download authenticated.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'supplier-evidence',
  'supplier-evidence',
  false,
  26214400, -- 25 MB
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- Allow anon to upload files (supplier submits questionnaire without auth).
CREATE POLICY "Suppliers can upload evidence files"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'supplier-evidence');

-- Allow authenticated users (consultants/clients) to download evidence files.
CREATE POLICY "Authenticated users can download evidence files"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'supplier-evidence');

-- Allow authenticated users to delete evidence files (cleanup if needed).
CREATE POLICY "Authenticated users can delete evidence files"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'supplier-evidence');
