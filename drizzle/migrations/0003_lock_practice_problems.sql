DROP POLICY IF EXISTS "Practice problems are readable" ON public.practice_problems;
REVOKE ALL ON public.practice_problems FROM anon, authenticated;
GRANT ALL ON public.practice_problems TO service_role;