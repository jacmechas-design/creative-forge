-- The admin panel now relies only on user_roles (the hard-coded owner email was removed from the app).
-- Make sure the owner's account always has the admin role, including if it signs up after
-- 20261114200000_restore_store_schema.sql was applied. Requires that migration. Safe to re-run.

CREATE OR REPLACE FUNCTION public.grant_owner_admin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) = 'jptproducts1946@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_owner_admin ON auth.users;
CREATE TRIGGER on_auth_user_owner_admin AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.grant_owner_admin();

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin' FROM auth.users WHERE lower(email) = 'jptproducts1946@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;
