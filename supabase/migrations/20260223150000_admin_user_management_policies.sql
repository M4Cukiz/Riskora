-- ============================================================================
-- Admin User Management RLS Policies
-- Allows admins to: view all profiles, delete profiles, manage all user_roles
-- ============================================================================

-- ── 1. PROFILES: Allow admins to view ALL profiles ─────────────────────────
CREATE POLICY "Admins can view all profiles"
ON public.profiles
FOR SELECT
USING (public.has_role(auth.uid(), 'admin'));

-- ── 2. PROFILES: Allow admins to delete profiles ───────────────────────────
CREATE POLICY "Admins can delete profiles"
ON public.profiles
FOR DELETE
USING (public.has_role(auth.uid(), 'admin'));

-- ── 3. PROFILES: Allow admins to update any profile ────────────────────────
CREATE POLICY "Admins can update all profiles"
ON public.profiles
FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'));

-- ── 4. USER_ROLES: Allow admins to view ALL user roles ─────────────────────
-- The existing "Users can view their own roles" only lets users see their own.
-- The existing "Admins can manage all roles" FOR ALL already covers SELECT,
-- but let's add an explicit SELECT policy for clarity and reliability.
CREATE POLICY "Admins can view all roles"
ON public.user_roles
FOR SELECT
USING (public.has_role(auth.uid(), 'admin'));

-- ── 5. USER_ROLES: Explicit INSERT policy for admins ───────────────────────
-- The FOR ALL policy sometimes has issues with INSERT's WITH CHECK.
-- Adding an explicit INSERT policy resolves the 42501 error.
CREATE POLICY "Admins can insert roles"
ON public.user_roles
FOR INSERT
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ── 6. USER_ROLES: Explicit UPDATE policy for admins ───────────────────────
CREATE POLICY "Admins can update roles"
ON public.user_roles
FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'));

-- ── 7. USER_ROLES: Explicit DELETE policy for admins ───────────────────────
CREATE POLICY "Admins can delete roles"
ON public.user_roles
FOR DELETE
USING (public.has_role(auth.uid(), 'admin'));

-- ── 8. CLIENTS: Allow admins to view all clients (for stats) ───────────────
CREATE POLICY "Admins can view all clients"
ON public.clients
FOR SELECT
USING (public.has_role(auth.uid(), 'admin'));

-- ── 9. SUPPLIERS: Allow admins to view all suppliers (for stats) ───────────
CREATE POLICY "Admins can view all suppliers"
ON public.suppliers
FOR SELECT
USING (public.has_role(auth.uid(), 'admin'));

-- ── 10. ASSESSMENTS: Allow admins to view all assessments (for stats) ──────
CREATE POLICY "Admins can view all assessments"
ON public.supplier_assessments
FOR SELECT
USING (public.has_role(auth.uid(), 'admin'));
