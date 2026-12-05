import { MapPin } from "lucide-react";

export interface PreviewData {
  title: string;
  description: string;
  imageUrls: string[];
  locationText: string | null;
  rent: number;
  category?: string;
}

/**
 * ジモティー風の掲載プレビュー（デモ用の表示イメージ）。
 * 実際のジモティーの画面デザインとは異なります。
 */
export function JimotyPreview({ data }: { data: PreviewData }) {
  return (
    <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
      <div className="flex items-center justify-between bg-[#3e9a3b] px-3 py-1.5 text-xs text-white">
        <span className="font-bold tracking-wide">掲載プレビュー</span>
        <span className="opacity-90">{data.category ?? "賃貸物件"}</span>
      </div>
      <div className="space-y-3 p-4">
        <h3 className="text-base font-bold leading-snug">{data.title || "（タイトル未設定）"}</h3>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="text-lg font-bold text-[#d0443a] tabular">{data.rent.toLocaleString("ja-JP")}円<span className="text-xs font-normal text-muted-foreground">/月</span></span>
          {data.locationText && (
            <span className="flex items-center gap-1 text-muted-foreground">
              <MapPin className="size-3.5" />
              {data.locationText}
            </span>
          )}
        </div>
        {data.imageUrls.length > 0 ? (
          <div className="grid grid-cols-4 gap-1">
            {data.imageUrls.slice(0, 8).map((url, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={url + i} src={url} alt="" className={i === 0 ? "col-span-4 aspect-[16/9] w-full rounded object-cover" : "aspect-square w-full rounded object-cover"} />
            ))}
          </div>
        ) : (
          <p className="rounded bg-red-50 px-3 py-2 text-xs text-red-700">画像がありません（投稿には1枚以上の画像が必要です）</p>
        )}
        <div className="whitespace-pre-wrap border-t pt-3 text-sm leading-relaxed">{data.description || "（説明文未設定）"}</div>
      </div>
    </div>
  );
}
