import { z } from "zod";
import { SECTION_KEYS } from "./render";

export const templateSchema = z.object({
  name: z.string().trim().min(1, "テンプレート名を入力してください").max(50),
  description: z.string().trim().max(200).nullish().transform((v) => v || null),
  titleTemplate: z.string().trim().min(1, "タイトルのテンプレートを入力してください").max(200),
  descriptionTemplate: z.string().trim().min(1, "説明文のテンプレートを入力してください").max(5000),
  sectionOrder: z.array(z.enum(SECTION_KEYS)).max(SECTION_KEYS.length).refine((v) => new Set(v).size === v.length, "項目が重複しています"),
  contactInfo: z.string().trim().max(500),
  callToAction: z.string().trim().max(300),
});
export type TemplateInput = z.infer<typeof templateSchema>;
