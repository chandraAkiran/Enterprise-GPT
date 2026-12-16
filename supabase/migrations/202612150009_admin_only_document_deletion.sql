-- Employees must not delete company documents directly through the
-- Supabase client. Document deletion is performed by the authenticated
-- admin-only FastAPI endpoint using the backend service-role client.
--
-- The service-role client bypasses RLS, so this does not block approved
-- admin deletion or change company-wide document reads through the backend.
DROP POLICY IF EXISTS "Users can delete their own documents"
    ON public.documents;
