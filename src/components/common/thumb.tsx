import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

/** 物件画像のサムネイル（許可された URL のみ表示） */
export function Thumb({ src, alt, className }: { src?: string | null; alt: string; className?: string }) {
  if (!src) {
    return (
      <div className={cn("flex items-center justify-center rounded-md bg-muted text-muted-foreground", className)} title="画像なし">
        <ImageOff className="size-4" />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" className={cn("rounded-md bg-muted object-cover", className)} />;
}
