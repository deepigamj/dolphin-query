/**
 * Browser-safe helpers that classify a SQL statement. Only read-only queries
 * (SELECT / WITH ... SELECT) are ever executed against the sample database.
 */

const WRITE_WORDS =
  /\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|copy|vacuum|call|do|merge|comment|reindex|listen|notify|set|reset)\b/i;

function stripComments(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .trim();
}

export function getStatementType(sql: string): string {
  const cleaned = stripComments(sql).replace(/^\(+/, "");
  const match = /^(\w+)(?:\s+(\w+))?/.exec(cleaned);
  if (!match) return "—";
  const first = (match[1] ?? "").toUpperCase();
  const second = (match[2] ?? "").toUpperCase();
  if (first === "WITH") return isReadOnlySql(sql) ? "WITH / SELECT" : "WITH";
  if (["CREATE", "DROP", "ALTER", "TRUNCATE"].includes(first) && second) {
    return `${first} ${second}`;
  }
  if (first === "DELETE" || first === "INSERT") return first;
  return first;
}

export function isReadOnlySql(sql: string): boolean {
  const cleaned = stripComments(sql).replace(/;\s*$/, "");
  if (!cleaned) return false;
  if (cleaned.includes(";")) return false;
  if (!/^\(*\s*(select|with)\s/i.test(cleaned)) return false;
  return !WRITE_WORDS.test(cleaned);
}
