"use client";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";

export type FilterField =
  | { type: "text"; name: string; placeholder: string; className?: string }
  | { type: "number"; name: string; placeholder: string; className?: string }
  | { type: "date"; name: string; placeholder: string; className?: string }
  | { type: "select"; name: string; label: string; options: { value: string; label: string }[]; className?: string };

/** URL のクエリパラメータと同期する絞り込みフォーム（DB 側で絞り込み） */
export function FilterBar({ fields }: { fields: FilterField[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.name, params.get(f.name) ?? ""])));

  const apply = (next: Record<string, string>) => {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v) sp.set(k, v);
      else sp.delete(k);
    }
    sp.delete("page");
    startTransition(() => router.push(`${pathname}?${sp.toString()}`));
  };
  const hasValue = Object.values(values).some(Boolean);

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        apply(values);
      }}
    >
      {fields.map((f) =>
        f.type === "select" ? (
          <NativeSelect
            key={f.name}
            aria-label={f.label}
            value={values[f.name]}
            className={f.className ?? "w-auto min-w-32"}
            onChange={(e) => {
              const next = { ...values, [f.name]: e.target.value };
              setValues(next);
              apply(next);
            }}
          >
            <option value="">{f.label}</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        ) : (
          <div key={f.name} className={f.className ?? (f.type === "date" ? "relative w-40" : "relative w-full sm:w-56")}>
            {f.type === "text" && <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />}
            <Input
              type={f.type === "number" ? "number" : f.type === "date" ? "date" : "search"}
              inputMode={f.type === "number" ? "numeric" : undefined}
              placeholder={f.placeholder}
              aria-label={f.placeholder}
              value={values[f.name]}
              className={f.type === "text" ? "pl-8" : undefined}
              onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
            />
          </div>
        ),
      )}
      <Button type="submit" variant="outline" loading={pending}>
        検索
      </Button>
      {hasValue && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            const cleared = Object.fromEntries(fields.map((f) => [f.name, ""]));
            setValues(cleared);
            apply(cleared);
          }}
        >
          <X />
          条件をクリア
        </Button>
      )}
    </form>
  );
}
