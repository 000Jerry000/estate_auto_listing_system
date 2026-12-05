"use client";
import { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface TableSpec {
  columns: { key: string; label: string }[];
  rows: Record<string, string | number>[];
}

/** グラフと表表示を切り替えられるカード（アクセシビリティ用の表表示を常に提供） */
export function ChartCard({ title, description, table, children, className }: { title: string; description?: string; table: TableSpec; children: React.ReactNode; className?: string }) {
  const [mode, setMode] = useState<"chart" | "table">("chart");
  return (
    <Card className={className}>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <div className="flex rounded-md border p-0.5" role="group" aria-label="表示切替">
          {(["chart", "table"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              title={m === "chart" ? "グラフで表示" : "表で表示"}
              className={cn("rounded px-1.5 py-1 cursor-pointer", mode === m ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {m === "chart" ? <BarChart3 className="size-3.5" /> : <Table2 className="size-3.5" />}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {mode === "chart" ? (
          children
        ) : (
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-surface">
                <tr className="border-b">
                  {table.columns.map((c) => (
                    <th key={c.key} className="px-2 py-1.5 text-left font-medium text-muted-foreground">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-b last:border-0">
                    {table.columns.map((c) => (
                      <td key={c.key} className="px-2 py-1.5 tabular">
                        {r[c.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
