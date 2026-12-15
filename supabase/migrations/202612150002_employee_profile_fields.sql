-- Extend employee profiles with editable directory fields.
-- Role remains a protected permission field managed only by admin-authorized backend routes.
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS name text,
    ADD COLUMN IF NOT EXISTS department text,
    ADD COLUMN IF NOT EXISTS job_title text;

COMMENT ON COLUMN public.profiles.name IS 'Employee display name';
COMMENT ON COLUMN public.profiles.department IS 'Employee department; informational metadata, not an authorization boundary';
COMMENT ON COLUMN public.profiles.job_title IS 'Employee job title';
