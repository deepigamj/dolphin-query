DROP POLICY IF EXISTS "Query history is readable" ON public.query_history;
DROP POLICY IF EXISTS "Practice attempts are readable" ON public.practice_attempts;
REVOKE ALL ON public.query_history FROM anon, authenticated;
REVOKE ALL ON public.practice_attempts FROM anon, authenticated;