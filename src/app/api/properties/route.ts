import { apiRoute } from "@/lib/api";
import { listProperties, propertyFilterSchema } from "@/server/queries/properties";

export const GET = apiRoute({ body: propertyFilterSchema }, async ({ body }) => listProperties(body));
