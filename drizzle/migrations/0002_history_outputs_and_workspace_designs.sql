ALTER TABLE public.query_history
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'workspace',
  ADD COLUMN IF NOT EXISTS is_correct boolean,
  ADD COLUMN IF NOT EXISTS problem_number integer,
  ADD COLUMN IF NOT EXISTS database_name text NOT NULL DEFAULT 'demo',
  ADD COLUMN IF NOT EXISTS result_columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS result_rows jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS query_history_created_at_idx ON public.query_history (created_at DESC);

CREATE TABLE public.saved_designs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  database_name text NOT NULL,
  schema_name text NOT NULL UNIQUE,
  dialect text NOT NULL,
  design jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.saved_designs TO service_role;
ALTER TABLE public.saved_designs ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.create_design_schema(p_base text, p_tables jsonb)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  base text;
  target text;
  n int := 1;
  t jsonb;
  c jsonb;
  tname text;
  cname text;
  raw_type text;
  ctype text;
  cols text[];
  pk text;
BEGIN
  IF jsonb_typeof(p_tables) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_tables) = 0
     OR jsonb_array_length(p_tables) > 20 THEN
    RAISE EXCEPTION 'A design needs 1 to 20 tables';
  END IF;

  base := btrim(left(regexp_replace(lower(coalesce(p_base, '')), '[^a-z0-9_]+', '_', 'g'), 40), '_');
  IF base = '' THEN base := 'design'; END IF;
  target := 'd_' || base;
  WHILE EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = target) LOOP
    n := n + 1;
    target := 'd_' || base || '_' || n;
  END LOOP;

  EXECUTE format('CREATE SCHEMA %I', target);

  FOR t IN SELECT value FROM jsonb_array_elements(p_tables) LOOP
    tname := t->>'name';
    IF tname IS NULL OR tname !~ '^[a-z_][a-z0-9_]{0,62}$' THEN
      RAISE EXCEPTION 'Invalid table name: %', tname;
    END IF;
    cols := ARRAY[]::text[];
    pk := NULL;
    FOR c IN SELECT value FROM jsonb_array_elements(coalesce(t->'columns', '[]'::jsonb)) LIMIT 40 LOOP
      cname := c->>'name';
      IF cname IS NULL OR cname !~ '^[a-z_][a-z0-9_]{0,62}$' THEN
        RAISE EXCEPTION 'Invalid column name: %', cname;
      END IF;
      raw_type := lower(coalesce(c->>'type', ''));
      ctype := CASE
        WHEN raw_type ~ 'interval' THEN 'text'
        WHEN raw_type ~ 'bigint|bigserial' THEN 'bigint'
        WHEN raw_type ~ 'int|serial' THEN 'integer'
        WHEN raw_type ~ 'dec|numeric|float|double|real|money' THEN 'numeric'
        WHEN raw_type ~ 'bool' THEN 'boolean'
        WHEN raw_type ~ 'timestamp|datetime' THEN 'timestamptz'
        WHEN raw_type ~ '^date' THEN 'date'
        WHEN raw_type ~ '^time' THEN 'time'
        WHEN raw_type ~ 'json' THEN 'jsonb'
        WHEN raw_type ~ 'uuid' THEN 'uuid'
        ELSE 'text'
      END;
      cols := cols || format('%I %s', cname, ctype);
      IF c->>'key' = 'PK' AND pk IS NULL THEN pk := cname; END IF;
    END LOOP;
    IF coalesce(array_length(cols, 1), 0) = 0 THEN
      RAISE EXCEPTION 'Table % has no columns', tname;
    END IF;
    IF pk IS NOT NULL THEN cols := cols || format('PRIMARY KEY (%I)', pk); END IF;
    EXECUTE format('CREATE TABLE %I.%I (%s)', target, tname, array_to_string(cols, ', '));
  END LOOP;

  RETURN target;
END;
$$;

REVOKE ALL ON FUNCTION public.create_design_schema(text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_design_schema(text, jsonb) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_design_schema(text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.exec_readonly_in(p_schema text, query_text text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = demo, pg_temp
AS $$
DECLARE
  cleaned text;
  result jsonb;
BEGIN
  IF p_schema IS NULL OR (p_schema <> 'demo' AND p_schema !~ '^d_[a-z0-9_]+$') THEN
    RAISE EXCEPTION 'Unknown database';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = p_schema) THEN
    RAISE EXCEPTION 'Unknown database';
  END IF;

  cleaned := btrim(regexp_replace(query_text, ';\s*$', ''));
  IF cleaned = '' THEN
    RAISE EXCEPTION 'Empty query';
  END IF;
  IF position(';' in cleaned) > 0 THEN
    RAISE EXCEPTION 'Only a single statement is allowed';
  END IF;
  IF lower(cleaned) !~ '^(select|with)\s' THEN
    RAISE EXCEPTION 'Only SELECT queries are allowed';
  END IF;
  IF lower(cleaned) ~ '\m(insert|update|delete|drop|alter|create|truncate|grant|revoke|copy|vacuum|call|do|merge|comment|reindex|listen|notify|set|reset)\M' THEN
    RAISE EXCEPTION 'Only read-only SELECT queries are allowed';
  END IF;

  PERFORM set_config('search_path', format('%I, pg_temp', p_schema), true);
  EXECUTE format('SELECT coalesce(jsonb_agg(t), ''[]''::jsonb) FROM (%s) t', cleaned) INTO result;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.exec_readonly_in(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.exec_readonly_in(text, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.exec_readonly_in(text, text) TO service_role;