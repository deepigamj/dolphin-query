import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** "demo" is the sample store; "d_*" are databases made in the Database Designer. */
const databaseSchema = z
  .string()
  .regex(/^(demo|d_[a-z0-9_]+)$/)
  .default("demo");

const promptSchema = z.object({
  prompt: z.string().min(3).max(2000),
  language: z.string().min(2).max(40).default("English"),
  database: databaseSchema,
});

const sqlSchema = z.object({
  sql: z.string().min(3).max(5000),
  prompt: z.string().max(2000).default(""),
  database: databaseSchema,
});

const attemptSchema = z.object({
  problemId: z.string().uuid(),
  sql: z.string().min(3).max(5000),
});

/** How many result rows each history entry keeps for the History page. */
const HISTORY_ROW_CAP = 100;

type Cell = string | number | boolean | null;

export const generateSql = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => promptSchema.parse(input))
  .handler(async ({ data }) => {
    const { generateSqlFromPrompt } = await import("./dolphin.server");
    const result = await generateSqlFromPrompt(data.prompt, data.language, data.database);
    if (!result.runnable) {
      // Write statements are not executed, but they still belong in the history.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("query_history").insert({
        prompt: data.prompt,
        sql: result.sql,
        status: "not_run",
        source: "workspace",
        database_name: data.database,
      });
    }
    return result;
  });

export const runQuery = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => sqlSchema.parse(input))
  .handler(async ({ data }) => {
    const { runReadOnlySql } = await import("./dolphin.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    try {
      const result = await runReadOnlySql(data.sql, data.database);
      await supabaseAdmin.from("query_history").insert({
        prompt: data.prompt || "(manual SQL)",
        sql: data.sql,
        row_count: result.rowCount,
        duration_ms: result.durationMs,
        status: "success",
        source: "workspace",
        database_name: data.database,
        result_columns: result.columns,
        result_rows: result.rows.slice(0, HISTORY_ROW_CAP),
      });
      return { ok: true as const, ...result };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Query failed";
      await supabaseAdmin.from("query_history").insert({
        prompt: data.prompt || "(manual SQL)",
        sql: data.sql,
        status: "error",
        error: message,
        source: "workspace",
        database_name: data.database,
      });
      return {
        ok: false as const,
        error: message,
        columns: [] as string[],
        rows: [] as Record<string, Cell>[],
        rowCount: 0,
        durationMs: 0,
      };
    }
  });

export const explainQuery = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ sql: z.string().min(3).max(5000) }).parse(input))
  .handler(async ({ data }) => {
    const { explainSql } = await import("./dolphin.server");
    return { explanation: await explainSql(data.sql) };
  });

export type HistoryEntry = {
  id: string;
  prompt: string;
  sql: string;
  row_count: number;
  duration_ms: number;
  status: string;
  error: string | null;
  created_at: string;
  source: string;
  is_correct: boolean | null;
  problem_number: number | null;
  database_name: string;
  result_columns: string[];
  result_rows: Record<string, Cell>[];
};

export const listHistory = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        offset: z.number().int().min(0).default(0),
        limit: z.number().int().min(1).max(50).default(15),
        filter: z.enum(["all", "success", "failed"]).default("all"),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data }) => {
    // query_history is closed to direct browser access; read it server-side only.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("query_history")
      .select(
        "id, prompt, sql, row_count, duration_ms, status, error, created_at, source, is_correct, problem_number, database_name, result_columns, result_rows",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);
    if (data.filter === "success") q = q.eq("status", "success").or("is_correct.is.null,is_correct.eq.true");
    if (data.filter === "failed") q = q.or("status.eq.error,is_correct.eq.false");

    const { data: rows, error, count } = await q;
    if (error) throw new Error(error.message);
    const items = (rows ?? []) as unknown as HistoryEntry[];
    return {
      items,
      total: count ?? items.length,
      hasMore: data.offset + items.length < (count ?? 0),
    };
  });

export const listProblems = createServerFn({ method: "GET" }).handler(async () => {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data, error } = await supabase
    .from("practice_problems")
    .select("id, number, difficulty, topic, question, tables, hint, pro_tip")
    .order("number", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
});

export const getExpectedOutput = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ problemId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { runReadOnlySql } = await import("./dolphin.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: problem, error } = await supabaseAdmin
      .from("practice_problems")
      .select("solution_sql")
      .eq("id", data.problemId)
      .single();
    if (error || !problem) throw new Error("Problem not found");
    return runReadOnlySql(problem.solution_sql);
  });

export const checkAnswer = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => attemptSchema.parse(input))
  .handler(async ({ data }) => {
    const { runReadOnlySql, normalizeRows } = await import("./dolphin.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: problem, error } = await supabaseAdmin
      .from("practice_problems")
      .select("solution_sql, number, question")
      .eq("id", data.problemId)
      .single();
    if (error || !problem) throw new Error("Problem not found");
    const label = `Practice #${problem.number}: ${problem.question}`;

    try {
      const attempt = await runReadOnlySql(data.sql);
      const expected = await runReadOnlySql(problem.solution_sql);
      const isCorrect = normalizeRows(attempt.rows) === normalizeRows(expected.rows);

      await Promise.all([
        supabaseAdmin.from("practice_attempts").insert({
          problem_id: data.problemId,
          submitted_sql: data.sql,
          is_correct: isCorrect,
          row_count: attempt.rowCount,
          duration_ms: attempt.durationMs,
        }),
        supabaseAdmin.from("query_history").insert({
          prompt: label,
          sql: data.sql,
          row_count: attempt.rowCount,
          duration_ms: attempt.durationMs,
          status: "success",
          source: "practice",
          is_correct: isCorrect,
          problem_number: problem.number,
          result_columns: attempt.columns,
          result_rows: attempt.rows.slice(0, HISTORY_ROW_CAP),
        }),
      ]);

      return { ok: true as const, isCorrect, ...attempt };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Query failed";
      await Promise.all([
        supabaseAdmin.from("practice_attempts").insert({
          problem_id: data.problemId,
          submitted_sql: data.sql,
          is_correct: false,
        }),
        supabaseAdmin.from("query_history").insert({
          prompt: label,
          sql: data.sql,
          status: "error",
          error: message,
          source: "practice",
          is_correct: false,
          problem_number: problem.number,
        }),
      ]);
      return {
        ok: false as const,
        isCorrect: false,
        error: message,
        columns: [] as string[],
        rows: [] as Record<string, Cell>[],
        rowCount: 0,
        durationMs: 0,
      };
    }
  });

export const getProgress = createServerFn({ method: "GET" }).handler(async () => {
  // practice_attempts is closed to direct browser access; only solved ids leave the server.
  const { supabase } = await import("@/integrations/supabase/client");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [{ count: total }, { data: attempts }] = await Promise.all([
    supabase.from("practice_problems").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("practice_attempts").select("problem_id").eq("is_correct", true),
  ]);
  const solvedIds = [...new Set((attempts ?? []).map((a) => a.problem_id))];
  return { solved: solvedIds.length, total: total ?? 0, solvedIds };
});

export const designSchema = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        prompt: z.string().min(10).max(4000),
        dialect: z.string().min(2).max(40).default("MySQL"),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { designSchemaFromPrompt, createDesignInWorkspace } = await import("./dolphin.server");
    const design = await designSchemaFromPrompt(data.prompt, data.dialect);
    try {
      const workspaceSchema = await createDesignInWorkspace(design);
      return { ...design, workspaceSchema, workspaceError: null as string | null };
    } catch (error) {
      return {
        ...design,
        workspaceSchema: null as string | null,
        workspaceError: error instanceof Error ? error.message : "Could not add it to the Workspace",
      };
    }
  });

export const listLiveTables = createServerFn({ method: "GET" }).handler(async () => {
  const { listLiveSchema } = await import("./dolphin.server");
  return listLiveSchema();
});
