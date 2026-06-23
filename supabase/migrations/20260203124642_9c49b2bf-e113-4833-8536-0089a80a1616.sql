-- Create enum for criticality levels
CREATE TYPE public.criticality_level AS ENUM ('very_high', 'high', 'medium', 'low');

-- Create enum for evaluation status
CREATE TYPE public.evaluation_status AS ENUM ('in_progress', 'completed', 'pending_questionnaire', 'approved', 'rejected', 'escalated');

-- Create enum for supplier type
CREATE TYPE public.supplier_type AS ENUM ('new', 'existing');

-- Create profiles table for user data
CREATE TABLE public.profiles (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    email TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create evaluations table
CREATE TABLE public.evaluations (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL,
    supplier_name TEXT NOT NULL,
    supplier_type supplier_type NOT NULL,
    is_it_service BOOLEAN,
    business_criticality TEXT,
    data_access_level TEXT,
    dependency_level TEXT,
    subcontractor_visibility TEXT,
    criticality_level criticality_level,
    status evaluation_status NOT NULL DEFAULT 'in_progress',
    recommendations TEXT[],
    notes TEXT,
    has_recent_questionnaire BOOLEAN DEFAULT false,
    is_similar_service BOOLEAN,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluations ENABLE ROW LEVEL SECURITY;

-- RLS policies for profiles
CREATE POLICY "Users can view their own profile"
ON public.profiles FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own profile"
ON public.profiles FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- RLS policies for evaluations
CREATE POLICY "Users can view their own evaluations"
ON public.evaluations FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own evaluations"
ON public.evaluations FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own evaluations"
ON public.evaluations FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own evaluations"
ON public.evaluations FOR DELETE
USING (auth.uid() = user_id);

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create triggers for automatic timestamp updates
CREATE TRIGGER update_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_evaluations_updated_at
BEFORE UPDATE ON public.evaluations
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (user_id, email, full_name)
    VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create trigger for auto profile creation
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();