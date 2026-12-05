import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getJobDriver } from "@/server/jobs/driver";

export const dynamic = "force-dynamic";

/** ヘルスチェック（認証不要・機密情報は返さない） */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", database: "ok", jobDriver: getJobDriver().name, time: new Date().toISOString() });
  } catch {
    return NextResponse.json({ status: "error", database: "unavailable" }, { status: 503 });
  }
}
