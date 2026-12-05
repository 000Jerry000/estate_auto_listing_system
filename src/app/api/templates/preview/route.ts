import { z } from "zod";
import { apiRoute } from "@/lib/api";
import { templateSchema } from "@/server/templates/schema";
import { previewTemplate } from "@/server/templates/service";

const body = templateSchema.omit({ name: true, description: true }).extend({ propertyId: z.string().uuid().nullish() });

export const POST = apiRoute({ body, rateLimit: { limit: 120, windowMs: 60_000 } }, async ({ body }) => {
  const { propertyId, ...template } = body;
  return previewTemplate(template, propertyId);
});
