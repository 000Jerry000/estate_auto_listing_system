import { apiRoute } from "@/lib/api";
import { getDashboardData } from "@/server/queries/dashboard";

export const GET = apiRoute({}, async () => getDashboardData());
