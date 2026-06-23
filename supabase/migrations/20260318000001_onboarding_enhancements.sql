-- Add fields to client_requests
ALTER TABLE client_requests 
ADD COLUMN selected_tier VARCHAR(50),
ADD COLUMN requested_evaluations INTEGER,
ADD COLUMN tracking_token UUID DEFAULT gen_random_uuid();

-- Add fields to clients
ALTER TABLE clients
ADD COLUMN onboarding_completed BOOLEAN DEFAULT false;

-- Create notifications table
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- RLS for notifications
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
ON notifications FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
ON notifications FOR UPDATE
USING (auth.uid() = user_id);
