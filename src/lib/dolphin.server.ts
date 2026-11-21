/**
 * Server-only helpers for Dolphin AI Studio: schema metadata, the Lovable AI
 * Gateway calls and the read-only SQL executor.
 */

import { getStatementType, isReadOnlySql } from "./sql-kind";

export type ExplanationStep = { code: string; text: string };

export type GeneratedQuery = {
  sql: string;
  explanation: ExplanationStep[];
  notes: string;
  statementType: string;
  runnable: boolean;
};

export type Cell = string | number | boolean | null;

export type QueryResult = {
  columns: string[];
  rows: Record<string, Cell>[];
  rowCount: number;
  durationMs: number;
};

export const DEMO_SCHEMA = `customers(customer_id text PK, name, email, city, country, signup_date date)
categories(category_id int PK, name)
products(product_id int PK, name, category_id int FK -> categories, price numeric, stock int)
orders(order_id int PK, customer_id text FK -> customers, order_date date, total_amount numeric, status text)
order_items(order_item_id int PK, order_id int FK -> orders, product_id int FK -> products, quantity int, price numeric)
payments(payment_id int PK, order_id int FK -> orders, method text, amount numeric, paid_at date)
reviews(review_id int PK, product_id int FK -> products, customer_id text FK -> customers, rating int, comment text)`;

export const DEMO_TABLES = [
  "customers",
  "categories",
  "products",
  "orders",
  "order_items",
  "payments",
  "reviews",
] as const;

type ChatMessage = { role: "system" | "user"; content: string };

async function callGateway(messages: ChatMessage[]): Promise<string> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("AI is not configured on this project.");

  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": apiKey,
      "X-Lovable-AIG-SDK": "fetch",
    },
    body: JSON.stringify({
      model: "google/gemini-3.6-flash",
      messages,
      response_format: { type: "json_object" },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    if (res.status === 429) throw new Error("AI rate limit reached. Please try again shortly.");
    if (res.status === 402) throw new Error("AI credits exhausted. Please top up to continue.");
    throw new Error(`AI request failed [${res.status}]: ${body}`);
  }

  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return json.choices?.[0]?.message?.content ?? "";
}

function parseJson<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  return JSON.parse(cleaned) as T;
}

export async function generateSqlFromPrompt(
  prompt: string,
  language: string,
  database: string = "demo",
): Promise<GeneratedQuery> {
  const schemaText = await describeDatabase(database);
  const dbLabel = database === "demo" ? "sample store" : database;
  const raw = await callGateway([
    {
      role: "system",
      content: `You are a senior PostgreSQL engineer and SQL teacher inside "Dolphin AI Studio".
Write the SQL that does EXACTLY what the user asked for. Never answer a different question.

The selected database ("${dbLabel}") has this schema:

${schemaText}

Rules:
- PostgreSQL syntax only.
- Match the kind of statement to the request: questions and lookups -> SELECT; "create/make a table" -> CREATE TABLE; "add/insert" -> INSERT; "change/update" -> UPDATE; "remove/delete" -> DELETE; "add a column", "drop a table" etc. -> ALTER / DROP. Never turn a CREATE/INSERT/UPDATE/DELETE request into a SELECT.
- When the request is about the tables above, use their exact table and column names.
- When the request mentions tables that are not in the schema (e.g. students, employees), write the SQL for those tables anyway with sensible names and types, and say so in "notes".
- Use several statements separated by ";" only when the user asks for several things (e.g. create a table and add rows).
- Reference tables without a schema prefix. Do not end the last statement with a semicolon.
- For SELECT queries, add a sensible LIMIT when the result could be large, unless the user asked for a specific count.
- Format the SQL over multiple lines with uppercase keywords.
- The user may write in ${language} or any other language (for example Tamil or Hindi); understand it fully. Keep SQL identifiers and column aliases in English, and write the explanation and notes in ${language}.

Reply as JSON: {"sql": string, "explanation": [{"code": string, "text": string}], "notes": string}
Each explanation item pairs one clause of your SQL with a short plain sentence.
"notes" is one short sentence about correctness, assumptions or performance.`,
    },
    { role: "user", content: prompt },
  ]);

  const parsed = parseJson<Partial<GeneratedQuery>>(raw);
  const sql = (parsed.sql ?? "").trim().replace(/;$/, "");
  if (!sql) throw new Error("The AI could not build a query for that request.");

  return {
    sql,
    explanation: Array.isArray(parsed.explanation)
      ? parsed.explanation
          .filter((s) => s && typeof s.text === "string")
          .map((s) => ({ code: String(s.code ?? ""), text: String(s.text) }))
      : [],
    notes: typeof parsed.notes === "string" ? parsed.notes : "",
    statementType: getStatementType(sql),
    runnable: isReadOnlySql(sql),
  };
}

export async function explainSql(sql: string): Promise<ExplanationStep[]> {
  const raw = await callGateway([
    {
      role: "system",
      content: `You review PostgreSQL queries against this schema:

${DEMO_SCHEMA}

Reply as JSON: {"explanation": [{"code": string, "text": string}]} — one item per clause of the query, each with a short plain-English sentence.`,
    },
    { role: "user", content: sql },
  ]);
  const parsed = parseJson<{ explanation?: ExplanationStep[] }>(raw);
  return Array.isArray(parsed.explanation)
    ? parsed.explanation
        .filter((s) => s && typeof s.text === "string")
        .map((s) => ({ code: String(s.code ?? ""), text: String(s.text) }))
    : [];
}

export async function runReadOnlySql(sql: string, database: string = "demo"): Promise<QueryResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const started = Date.now();
  const { data, error } = await supabaseAdmin.rpc("exec_readonly_in", {
    p_schema: database,
    query_text: sql,
  });
  const durationMs = Date.now() - started;
  if (error) throw new Error(error.message);

  const raw = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
  const rows = raw.map((row) => {
    const out: Record<string, Cell> = {};
    for (const [key, value] of Object.entries(row)) {
      out[key] =
        value === null || value === undefined
          ? null
          : typeof value === "object"
            ? JSON.stringify(value)
            : (value as Cell);
    }
    return out;
  });
  const columns = rows.length > 0 ? Object.keys(rows[0]!) : [];
  return { columns, rows, rowCount: rows.length, durationMs };
}

export function normalizeRows(rows: Record<string, Cell>[]): string {
  return JSON.stringify(
    rows.map((row) =>
      Object.keys(row)
        .sort()
        .map((k) => String(row[k] ?? "")),
    ),
  );
}

/* ---------------------------- Schema designer ---------------------------- */

export type DesignColumnDTO = { name: string; type: string; key: "PK" | "FK" | null };
export type DesignTableDTO = { name: string; columns: DesignColumnDTO[] };
export type DesignRelationDTO = { from: string; to: string; label: string };

export type SchemaDesignDTO = {
  databaseName: string;
  dialect: string;
  tables: DesignTableDTO[];
  relations: DesignRelationDTO[];
  ddl: string;
  indexCount: number;
  normalization: string;
  validation: string[];
  notes: string;
  generatedAt: string;
};

export async function designSchemaFromPrompt(
  prompt: string,
  dialect: string,
): Promise<SchemaDesignDTO> {
  const raw = await callGateway([
    {
      role: "system",
      content: `You are a senior database architect. Design a normalized (3NF) ${dialect} schema from the user's requirements.

Reply as JSON only:
{
  "databaseName": snake_case name,
  "tables": [{"name": string, "columns": [{"name": string, "type": string, "key": "PK" | "FK" | null}]}],
  "relations": [{"from": table, "to": table, "label": short text}],
  "ddl": full ${dialect} DDL script as one string with newlines,
  "indexCount": number of indexes in the DDL,
  "normalization": e.g. "3NF Compliant",
  "validation": 3-5 short check strings, e.g. "All tables have primary keys",
  "notes": one short sentence of design advice
}

Rules:
- 4 to 14 tables depending on the requirements; include junction tables where needed.
- Every table has exactly one PK; mark foreign keys with "FK".
- The DDL must create the database/tables, foreign keys and useful indexes, valid for ${dialect}.
- Column list per table: keep the 4-8 most meaningful columns.`,
    },
    { role: "user", content: prompt },
  ]);

  const parsed = parseJson<Partial<SchemaDesignDTO>>(raw);
  const tables = (Array.isArray(parsed.tables) ? parsed.tables : [])
    .filter((t) => t && typeof t.name === "string")
    .map((t) => ({
      name: String(t.name),
      columns: (Array.isArray(t.columns) ? t.columns : [])
        .filter((c) => c && typeof c.name === "string")
        .map((c) => ({
          name: String(c.name),
          type: String(c.type ?? ""),
          key: c.key === "PK" || c.key === "FK" ? c.key : null,
        })),
    }));

  if (tables.length === 0) throw new Error("The AI could not design a schema for that request.");

  const names = new Set(tables.map((t) => t.name));
  const relations = (Array.isArray(parsed.relations) ? parsed.relations : [])
    .filter((r) => r && names.has(String(r.from)) && names.has(String(r.to)))
    .map((r) => ({ from: String(r.from), to: String(r.to), label: String(r.label ?? "") }));

  return {
    databaseName: String(parsed.databaseName ?? "generated_db"),
    dialect,
    tables,
    relations,
    ddl: String(parsed.ddl ?? "").trim(),
    indexCount: Number(parsed.indexCount ?? 0) || 0,
    normalization: String(parsed.normalization ?? "3NF Compliant"),
    validation: (Array.isArray(parsed.validation) ? parsed.validation : []).map(String).slice(0, 6),
    notes: String(parsed.notes ?? ""),
    generatedAt: new Date().toISOString(),
  };
}

export type ConnectedColumn = { name: string; type: string };
export type ConnectedTable = { name: string; columns: ConnectedColumn[] };
export type ConnectedDatabase = {
  schema: string;
  name: string;
  kind: "sample" | "design";
  tables: ConnectedTable[];
};

export async function listLiveSchema(): Promise<ConnectedDatabase[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [result, { data: designs }] = await Promise.all([
    runReadOnlySql(`SELECT c.table_schema AS schema_name,
       c.table_name AS table_name,
       string_agg(c.column_name || ':' || c.data_type, ',' ORDER BY c.ordinal_position) AS cols
FROM information_schema.columns c
WHERE c.table_schema = 'demo' OR c.table_schema LIKE 'd\\_%'
GROUP BY c.table_schema, c.table_name
ORDER BY c.table_schema, c.table_name`),
    supabaseAdmin
      .from("saved_designs")
      .select("schema_name, database_name, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const bySchema = new Map<string, ConnectedTable[]>();
  for (const r of result.rows) {
    const schema = String(r["schema_name"] ?? "");
    const list = bySchema.get(schema) ?? [];
    list.push({
      name: String(r["table_name"] ?? ""),
      columns: String(r["cols"] ?? "")
        .split(",")
        .filter(Boolean)
        .map((pair) => {
          const [name = "", type = ""] = pair.split(":");
          return { name, type };
        }),
    });
    bySchema.set(schema, list);
  }

  const out: ConnectedDatabase[] = [
    { schema: "demo", name: "ecommerce_db", kind: "sample", tables: bySchema.get("demo") ?? [] },
  ];
  for (const d of designs ?? []) {
    if (!bySchema.has(d.schema_name)) continue;
    out.push({
      schema: d.schema_name,
      name: d.database_name,
      kind: "design",
      tables: bySchema.get(d.schema_name) ?? [],
    });
  }
  return out;
}

/** Schema text for the AI prompt: the hand-written sample schema, or a design's live tables. */
export async function describeDatabase(database: string): Promise<string> {
  if (database === "demo") return DEMO_SCHEMA;
  const all = await listLiveSchema();
  const db = all.find((d) => d.schema === database);
  if (!db) throw new Error("That database no longer exists. Pick another one in the sidebar.");
  return db.tables
    .map((t) => `${t.name}(${t.columns.map((c) => `${c.name} ${c.type}`).join(", ")})`)
    .join("\n");
}

/** Turns any AI-provided name into a safe lowercase SQL identifier. */
export function toIdentifier(raw: string, fallback: string): string {
  let id = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  if (!id) id = fallback;
  if (/^[0-9]/.test(id)) id = `_${id}`;
  return id;
}

/** Creates the design as a real (empty) database the Workspace can browse and query. */
export async function createDesignInWorkspace(design: SchemaDesignDTO): Promise<string> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const usedTables = new Set<string>();
  const tables = design.tables.slice(0, 20).map((t, i) => {
    let name = toIdentifier(t.name, `table_${i + 1}`);
    while (usedTables.has(name)) name = `${name}_${i + 1}`;
    usedTables.add(name);
    const usedCols = new Set<string>();
    const columns = t.columns.slice(0, 40).map((c, j) => {
      let col = toIdentifier(c.name, `column_${j + 1}`);
      while (usedCols.has(col)) col = `${col}_${j + 1}`;
      usedCols.add(col);
      return { name: col, type: c.type, key: c.key };
    });
    return { name, columns };
  });

  const { data: schema, error } = await supabaseAdmin.rpc("create_design_schema", {
    p_base: design.databaseName,
    p_tables: tables,
  });
  if (error || !schema) throw new Error(error?.message ?? "Could not create the database");

  await supabaseAdmin.from("saved_designs").insert({
    database_name: design.databaseName,
    schema_name: schema,
    dialect: design.dialect,
    design: JSON.parse(JSON.stringify(design)),
  });
  return schema;
}
