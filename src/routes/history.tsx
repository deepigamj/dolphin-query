import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, XCircle, History as HistoryIcon, Loader2, Eye, Info } from "lucide-react";
import { TopNav } from "@/components/dolphin/TopNav";
import { highlightSql } from "@/components/dolphin/sql-highlight";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { listHistory, type HistoryEntry } from "@/lib/dolphin.functions";

const title = "Query History — Dolphin AI Studio";
const description =
  "Every Workspace and Practice run — correct and wrong — with the SQL and the output it returned.";

export const Route = createFileRoute("/history")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HistoryPage,
});

const PAGE = 15;
const FILTERS = [
  { id: "all", label: "All" },
  { id: "success", label: "Correct / Success" },
  { id: "failed", label: "Wrong / Failed" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];

function statusOf(row: HistoryEntry): { label: string; good: boolean | null } {
  if (row.status === "not_run") return { label: "Not run", good: null };
  if (row.status === "error") return { label: "Error", good: false };
  if (row.source === "practice") return row.is_correct ? { label: "Correct", good: true } : { label: "Wrong", good: false };
  return { label: "Success", good: true };
}

function HistoryPage() {
  const fetchHistory = useServerFn(listHistory);
  const [filter, setFilter] = useState<Filter>("all");
  const [rows, setRows] = useState<HistoryEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [inspect, setInspect] = useState<HistoryEntry | null>(null);

  const load = useCallback(
    async (offset: number, f: Filter) => {
      const res = await fetchHistory({ data: { offset, limit: PAGE, filter: f } });
      setRows((prev) => (offset === 0 ? res.items : [...prev, ...res.items]));
      setTotal(res.total);
      setHasMore(res.hasMore);
    },
    [fetchHistory],
  );

  useEffect(() => {
    setLoading(true);
    void load(0, filter).finally(() => setLoading(false));
  }, [load, filter]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <TopNav />
      <div className="scroll-slim flex-1 overflow-y-auto p-4">
        <section className="panel-surface mx-auto max-w-[1100px] p-6">
          <h1 className="flex items-center gap-2.5 text-[25px] font-bold tracking-tight">
            <HistoryIcon className="h-6 w-6 text-accent" strokeWidth={1.8} />
            Query History
          </h1>
          <p className="mt-1 text-[15px] text-muted-foreground">
            Every run from the Workspace and Practice — correct and wrong — with its output.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-4 py-1.5 text-[14px] font-medium transition-colors ${
                  filter === f.id ? "bg-primary text-primary-foreground" : "bg-secondary/50 hover:bg-secondary"
                }`}
              >
                {f.label}
              </button>
            ))}
            <span className="ml-auto text-[14px] text-muted-foreground">{total} runs</span>
          </div>

          <div className="mt-5 flex flex-col gap-3">
            {loading ? (
              <p className="flex items-center gap-2 text-[15px] text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading history...
              </p>
            ) : rows.length === 0 ? (
              <p className="text-[15px] text-muted-foreground">No runs yet — try the Workspace or Practice.</p>
            ) : (
              rows.map((row) => {
                const st = statusOf(row);
                return (
                  <article key={row.id} className="rounded-xl border border-border bg-secondary/15 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12.5px] font-medium">
                          {row.source === "practice" ? "Practice" : "Workspace"}
                        </span>
                        <p className="truncate text-[15.5px] font-medium">{row.prompt}</p>
                      </div>
                      <div className="flex items-center gap-4 text-[14px] text-muted-foreground">
                        <span>{new Date(row.created_at).toLocaleString()}</span>
                        <span>{row.row_count} rows</span>
                        <span>{(row.duration_ms / 1000).toFixed(3)} sec</span>
                        <StatusBadge label={st.label} good={st.good} />
                      </div>
                    </div>
                    <SqlBlock sql={row.sql} />
                    {row.error ? <p className="mt-2 text-[14px] text-destructive">{row.error}</p> : null}
                    {row.result_columns.length > 0 ? (
                      <ResultTable columns={row.result_columns} rows={row.result_rows.slice(0, 3)} />
                    ) : null}
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setInspect(row)}
                        className="flex items-center gap-2 rounded-lg border border-border bg-secondary/40 px-4 py-2 text-[14px] font-medium transition-colors hover:bg-secondary"
                      >
                        <Eye className="h-4 w-4" strokeWidth={1.8} />
                        Inspect
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {hasMore && !loading ? (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => {
                  setLoadingMore(true);
                  void load(rows.length, filter).finally(() => setLoadingMore(false));
                }}
                className="flex items-center gap-2 rounded-lg bg-primary px-6 py-2.5 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
              >
                {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Load more
              </button>
            </div>
          ) : null}
        </section>
      </div>

      <Dialog open={inspect !== null} onOpenChange={(open) => !open && setInspect(null)}>
        <DialogContent className="max-h-[85vh] max-w-[900px] overflow-y-auto">
          {inspect ? (
            <>
              <DialogHeader>
                <DialogTitle>{inspect.prompt}</DialogTitle>
              </DialogHeader>
              <div className="flex flex-wrap gap-4 text-[14px] text-muted-foreground">
                <span>{new Date(inspect.created_at).toLocaleString()}</span>
                <span>Database: {inspect.database_name}</span>
                <span>{inspect.row_count} rows</span>
                <span>{(inspect.duration_ms / 1000).toFixed(3)} sec</span>
                <StatusBadge {...statusOf(inspect)} />
              </div>
              <SqlBlock sql={inspect.sql} />
              {inspect.error ? <p className="text-[14px] text-destructive">{inspect.error}</p> : null}
              {inspect.result_columns.length > 0 ? (
                <ResultTable columns={inspect.result_columns} rows={inspect.result_rows} />
              ) : (
                <p className="flex items-center gap-2 text-[14px] text-muted-foreground">
                  <Info className="h-4 w-4" /> No output saved for this run.
                </p>
              )}
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatusBadge({ label, good }: { label: string; good: boolean | null }) {
  const cls = good === null ? "text-muted-foreground" : good ? "text-success" : "text-destructive";
  const Icon = good === false ? XCircle : good ? CheckCircle2 : Info;
  return (
    <span className={`flex items-center gap-1 font-medium ${cls}`}>
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
      {label}
    </span>
  );
}

function SqlBlock({ sql }: { sql: string }) {
  return (
    <pre className="scroll-slim mt-3 overflow-x-auto rounded-lg bg-secondary/20 p-3 font-mono text-[14px] leading-[1.9]">
      {sql.split("\n").map((line, i) => (
        <div key={i}>
          <code className="whitespace-pre">{highlightSql(line)}</code>
        </div>
      ))}
    </pre>
  );
}

function ResultTable({
  columns,
  rows,
}: {
  columns: string[];
  rows: Record<string, string | number | boolean | null>[];
}) {
  return (
    <div className="scroll-slim mt-3 overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-left text-[13.5px]">
        <thead>
          <tr className="bg-secondary/40 text-muted-foreground">
            {columns.map((c) => (
              <th key={c} className="border-b border-border px-3 py-2 font-normal">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {columns.map((c) => (
                <td key={c} className="border-b border-border px-3 py-2 font-mono">
                  {row[c] === null || row[c] === undefined ? "NULL" : String(row[c])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
