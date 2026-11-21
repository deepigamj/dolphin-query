import { useMemo, useState } from "react";
import {
  RefreshCw,
  Search,
  Database,
  Folder,
  Table2,
  ChevronDown,
  Loader2,
  Columns3,
  Sparkles,
  CheckCircle2,
} from "lucide-react";

export type SidebarDatabase = {
  schema: string;
  name: string;
  kind: "sample" | "design";
  tables: { name: string; columns: { name: string; type: string }[] }[];
};

type Props = {
  databases: SidebarDatabase[];
  isLoading: boolean;
  isFetching: boolean;
  onRefresh: () => void;
  active: string;
  onSelect: (schema: string) => void;
};

export function Sidebar({ databases, isLoading, isFetching, onRefresh, active, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [openDbs, setOpenDbs] = useState<Set<string>>(new Set([active]));
  const [openTable, setOpenTable] = useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      databases.map((db) => ({
        ...db,
        shown: q ? db.tables.filter((t) => t.name.toLowerCase().includes(q)) : db.tables,
      })),
    [databases, q],
  );

  function toggleDb(schema: string) {
    onSelect(schema);
    setOpenDbs((prev) => {
      const next = new Set(prev);
      if (next.has(schema) && schema === active) next.delete(schema);
      else next.add(schema);
      return next;
    });
  }

  return (
    <aside className="panel-surface scroll-slim flex w-[280px] shrink-0 flex-col overflow-y-auto p-4">
      <button
        type="button"
        onClick={onRefresh}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
      >
        <RefreshCw className={`h-[18px] w-[18px] ${isFetching ? "animate-spin" : ""}`} strokeWidth={2.4} />
        Refresh Schema
      </button>

      <div className="mt-6 flex items-center justify-between px-1">
        <span className="text-[13px] font-medium tracking-wide text-muted-foreground">
          CONNECTED DATABASES ({databases.length})
        </span>
        <Columns3 className="h-4 w-4 text-muted-foreground" strokeWidth={1.8} />
      </div>

      <div className="relative mt-3">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search tables..."
          className="h-10 w-full rounded-lg border border-border bg-secondary/50 pl-9 pr-3 text-[14px] placeholder:text-muted-foreground focus:border-ring focus:outline-none"
        />
      </div>

      <nav className="mt-4 flex flex-col gap-1">
        {isLoading ? (
          <div className="flex items-center gap-2 px-1.5 py-3 text-[14.5px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
            Loading schema...
          </div>
        ) : (
          visible.map((db) => {
            const isActive = db.schema === active;
            const isOpen = openDbs.has(db.schema) || (q.length > 0 && db.shown.length > 0);
            return (
              <div key={db.schema}>
                <button
                  type="button"
                  onClick={() => toggleDb(db.schema)}
                  title={isActive ? "Questions run on this database" : "Use this database"}
                  className={`flex w-full items-center gap-2.5 rounded-md px-1.5 py-2.5 text-left text-[15px] font-medium transition-colors ${
                    isActive ? "bg-primary/20 ring-1 ring-primary/50" : "hover:bg-secondary/60"
                  }`}
                >
                  {db.kind === "design" ? (
                    <Sparkles className="h-[18px] w-[18px] shrink-0 text-code-number" strokeWidth={1.8} />
                  ) : (
                    <Database className="h-[18px] w-[18px] shrink-0 text-accent" strokeWidth={1.8} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{db.name}</span>
                    <span className="block text-[12.5px] font-normal text-muted-foreground">
                      {db.kind === "design" ? "From Database Designer" : "Sample data"}
                    </span>
                  </span>
                  {isActive ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" strokeWidth={2} />
                  ) : null}
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "" : "-rotate-90"}`}
                  />
                </button>

                {isOpen ? (
                  <div className="pb-2">
                    <div className="flex items-center gap-2 rounded-md px-2 py-2 text-[15px] text-foreground/90">
                      <Folder className="h-[17px] w-[17px] text-code-number" strokeWidth={1.8} />
                      Tables ({db.shown.length})
                    </div>
                    <ul className="pl-3">
                      {db.shown.map((t) => {
                        const key = `${db.schema}.${t.name}`;
                        return (
                          <li key={key}>
                            <button
                              type="button"
                              onClick={() => setOpenTable(openTable === key ? null : key)}
                              className="flex w-full items-center gap-2.5 rounded-md px-2 py-[7px] text-left text-[14.5px] text-foreground/85 transition-colors hover:bg-secondary/70 hover:text-foreground"
                            >
                              <Table2 className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.8} />
                              <span className="flex-1 truncate">{t.name}</span>
                              <ChevronDown
                                className={`h-3.5 w-3.5 text-muted-foreground/70 transition-transform ${openTable === key ? "" : "-rotate-90"}`}
                              />
                            </button>
                            {openTable === key ? (
                              <ul className="mb-1 pl-8">
                                {t.columns.map((c) => (
                                  <li
                                    key={c.name}
                                    className="flex gap-2 py-[3px] text-[13px] text-muted-foreground"
                                  >
                                    <span className="truncate">{c.name}</span>
                                    <span className="truncate text-muted-foreground/60">{c.type}</span>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </li>
                        );
                      })}
                      {db.shown.length === 0 ? (
                        <li className="px-2 py-2 text-[14px] text-muted-foreground">No tables found.</li>
                      ) : null}
                    </ul>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </nav>
    </aside>
  );
}
