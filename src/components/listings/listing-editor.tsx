"use client";
import { useMemo, useState } from "react";
import { Check, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { JimotyPreview } from "./jimoty-preview";

interface Props {
  listingId: string;
  initial: { title: string; description: string; imageUrls: string[] };
  images: { url: string; caption: string | null }[];
  rent: number;
  locationText: string | null;
  maxImages: number;
  editable: boolean;
  lockedReason?: string | null;
}

export function ListingEditor({ listingId, initial, images, rent, locationText, maxImages, editable, lockedReason }: Props) {
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [selected, setSelected] = useState<string[]>(initial.imageUrls.length ? initial.imageUrls : images.slice(0, maxImages).map((i) => i.url));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, isPending } = useAction();

  const dirty = title !== initial.title || description !== initial.description || selected.join("|") !== (initial.imageUrls.length ? initial.imageUrls : images.slice(0, maxImages).map((i) => i.url)).join("|");
  const titleCount = useMemo(() => [...title].length, [title]);

  const toggle = (url: string) =>
    setSelected((prev) => {
      if (prev.includes(url)) return prev.filter((u) => u !== url);
      if (prev.length >= maxImages) return prev;
      // 物件画像の並び順を維持
      return images.map((i) => i.url).filter((u) => u === url || prev.includes(u));
    });

  const save = async () => {
    const e: Record<string, string> = {};
    if (titleCount < 5) e.title = "タイトルは5文字以上で入力してください";
    if (titleCount > 60) e.title = "タイトルは60文字以内で入力してください";
    if ([...description].length < 20) e.description = "説明文は20文字以上で入力してください";
    if (!selected.length) e.images = "画像を1枚以上選択してください";
    setErrors(e);
    if (Object.keys(e).length) return;
    await run("save", `/api/listings/${listingId}`, { method: "PATCH", body: { title, description, imageUrls: selected } });
  };

  const reset = () => {
    setTitle(initial.title);
    setDescription(initial.description);
    setSelected(initial.imageUrls.length ? initial.imageUrls : images.slice(0, maxImages).map((i) => i.url));
    setErrors({});
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>掲載内容の編集</CardTitle>
          <CardDescription>{editable ? "編集内容は右のプレビューに即時反映されます。投稿済みの掲載を保存すると「更新待ち」になります。" : lockedReason}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label={`タイトル（${titleCount}/60文字）`} error={errors.title}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} disabled={!editable} maxLength={80} />
          </Field>
          <Field label={`説明文（${[...description].length}文字）`} error={errors.description}>
            <Textarea rows={18} value={description} onChange={(e) => setDescription(e.target.value)} disabled={!editable} className="font-[inherit] text-sm leading-relaxed" />
          </Field>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm font-medium">
              掲載する画像
              <span className="text-xs font-normal text-muted-foreground">
                {selected.length}/{maxImages}枚まで選択
              </span>
            </div>
            {images.length ? (
              <div className="grid grid-cols-5 gap-2">
                {images.map((img) => {
                  const on = selected.includes(img.url);
                  return (
                    <button
                      key={img.url}
                      type="button"
                      disabled={!editable}
                      onClick={() => toggle(img.url)}
                      className={cn("relative cursor-pointer overflow-hidden rounded-md ring-2 ring-offset-1 disabled:cursor-not-allowed", on ? "ring-primary" : "opacity-50 ring-transparent hover:opacity-80")}
                      aria-pressed={on}
                      aria-label={`${img.caption ?? "画像"}を${on ? "除外" : "選択"}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.url} alt={img.caption ?? ""} className="aspect-square w-full object-cover" />
                      {on && (
                        <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-primary text-white">
                          <Check className="size-3" />
                        </span>
                      )}
                      <span className="absolute inset-x-0 bottom-0 bg-black/45 px-1 text-[10px] text-white">{img.caption ?? "写真"}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-red-700">物件に画像が登録されていません。投稿には1枚以上の画像が必要です。</p>
            )}
            {errors.images && <p className="text-xs text-destructive">{errors.images}</p>}
          </div>
          {editable && (
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={reset} disabled={!dirty}>
                <RotateCcw />
                元に戻す
              </Button>
              <Button onClick={save} loading={isPending("save")} disabled={!dirty}>
                <Save />
                保存する
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      <div className="space-y-2">
        <div className="text-sm font-medium">プレビュー</div>
        <div className="xl:sticky xl:top-4">
          <JimotyPreview data={{ title, description, imageUrls: selected, locationText, rent }} />
        </div>
      </div>
    </div>
  );
}
