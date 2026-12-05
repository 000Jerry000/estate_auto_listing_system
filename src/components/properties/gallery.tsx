"use client";
import { useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function Gallery({ images, name }: { images: { url: string; caption: string | null }[]; name: string }) {
  const [active, setActive] = useState(0);
  if (!images.length) {
    return (
      <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-lg bg-muted text-sm text-muted-foreground">
        <ImageOff className="size-6" />
        画像が登録されていません
      </div>
    );
  }
  const current = images[Math.min(active, images.length - 1)];
  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-lg bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current.url} alt={`${name} ${current.caption ?? ""}`} className="aspect-[4/3] w-full object-cover" />
        <span className="absolute bottom-2 right-2 rounded bg-black/55 px-2 py-0.5 text-xs text-white tabular">
          {current.caption ?? "写真"}・{active + 1}/{images.length}
        </span>
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {images.map((img, i) => (
          <button key={img.url} onClick={() => setActive(i)} className={cn("overflow-hidden rounded-md ring-2 ring-offset-1 cursor-pointer", i === active ? "ring-primary" : "ring-transparent opacity-80 hover:opacity-100")} aria-label={`${i + 1}枚目の画像を表示`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt={img.caption ?? ""} className="aspect-square w-full object-cover" loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
}
