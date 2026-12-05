import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { setTestUser, type ApiUser } from "@/lib/api";
import { resetWorld } from "../helpers/fixtures";
import { POST as collectionRun } from "@/app/api/collection/run/route";
import { PATCH as patchSetting } from "@/app/api/settings/[key]/route";
import { POST as createUserRoute } from "@/app/api/users/route";
import { POST as publishPropertyRoute } from "@/app/api/properties/[id]/publish/route";
import { PATCH as patchSourceRecord } from "@/app/api/demo/source-records/[id]/route";
import { GET as health } from "@/app/api/health/route";
import { GET as cronTick } from "@/app/api/cron/tick/route";

function req(method: string, url: string, body?: unknown) {
  return new NextRequest(new URL(url, "http://localhost:3000"), {
    method,
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.5" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) });

describe("API（認証・権限・入力検証）", () => {
  let users: { admin: ApiUser; operator: ApiUser; viewer: ApiUser };

  beforeEach(async () => {
    const w = await resetWorld();
    users = { admin: w.admin, operator: w.operator, viewer: w.viewer };
  });
  afterEach(() => setTestUser(undefined));

  it("未ログインは 401", async () => {
    setTestUser(null);
    const res = await collectionRun(req("POST", "/api/collection/run", { source: "ATBB" }));
    expect(res.status).toBe(401);
  });

  it("閲覧ユーザーは物件取得を実行できない（403）", async () => {
    setTestUser(users.viewer);
    const res = await collectionRun(req("POST", "/api/collection/run", { source: "ATBB" }));
    expect(res.status).toBe(403);
    expect(await prisma.automationJob.count()).toBe(0);
  });

  it("不正な入力は 400 と日本語のエラー内容を返す", async () => {
    setTestUser(users.operator);
    const res = await collectionRun(req("POST", "/api/collection/run", { source: "SUUMO" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe("入力内容に誤りがあります。");
    expect(json.issues[0].path).toBe("source");
  });

  it("運用担当者は物件取得ジョブを登録でき、監査ログが残る（実行中の重複登録はしない）", async () => {
    setTestUser(users.operator);
    const res = await collectionRun(req("POST", "/api/collection/run", { source: "BOTH" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.jobIds).toHaveLength(2);
    expect(json.message).toContain("物件取得を開始しました");

    const again = await (await collectionRun(req("POST", "/api/collection/run", { source: "ATBB" }))).json();
    expect(json.jobIds).toContain(again.jobId);
    expect(await prisma.automationJob.count()).toBe(2);

    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: "collection.run" } });
    expect(audit.userId).toBe(users.operator.id);
    expect(audit.ipAddress).toBe("203.0.113.5");
  });

  it("システム設定は管理者のみ変更でき、未知の項目・範囲外の値は拒否される", async () => {
    setTestUser(users.operator);
    expect((await patchSetting(req("PATCH", "/api/settings/monitoring", { notFoundThreshold: 4 }), ctx({ key: "monitoring" }))).status).toBe(403);

    setTestUser(users.admin);
    expect((await patchSetting(req("PATCH", "/api/settings/monitoring", { notFoundThreshold: 99 }), ctx({ key: "monitoring" }))).status).toBe(400);
    expect((await patchSetting(req("PATCH", "/api/settings/monitoring", { unknownKey: 1 }), ctx({ key: "monitoring" }))).status).toBe(400);
    expect((await patchSetting(req("PATCH", "/api/settings/nope", {}), ctx({ key: "nope" }))).status).toBe(404);

    const ok = await patchSetting(req("PATCH", "/api/settings/monitoring", { notFoundThreshold: 4 }), ctx({ key: "monitoring" }));
    expect(ok.status).toBe(200);
    const row = await prisma.systemSetting.findUniqueOrThrow({ where: { key: "monitoring" } });
    expect((row.value as { notFoundThreshold: number }).notFoundThreshold).toBe(4);
  });

  it("ユーザー作成は弱いパスワードを拒否し、パスワードをハッシュで保存する", async () => {
    setTestUser(users.admin);
    const weak = await createUserRoute(req("POST", "/api/users", { name: "新規", email: "new@test.jp", role: "VIEWER", password: "short" }));
    expect(weak.status).toBe(400);

    const ok = await createUserRoute(req("POST", "/api/users", { name: "新規", email: "New@Test.jp", role: "VIEWER", password: "LongEnough123" }));
    expect(ok.status).toBe(200);
    const json = await ok.json();
    expect(JSON.stringify(json)).not.toContain("passwordHash");
    const row = await prisma.user.findUniqueOrThrow({ where: { email: "new@test.jp" } });
    expect(row.passwordHash).not.toContain("LongEnough123");
    expect(row.passwordHash.startsWith("$2")).toBe(true);
  });

  it("無効化されたユーザーは操作できない", async () => {
    await prisma.user.update({ where: { id: users.operator.id }, data: { isActive: false } });
    const { loadActiveUser } = await import("@/lib/api");
    expect(await loadActiveUser(users.operator.id)).toBeNull();
    expect(await loadActiveUser(users.admin.id)).not.toBeNull();
  });

  it("存在しない物件の投稿は 404", async () => {
    setTestUser(users.operator);
    const res = await publishPropertyRoute(req("POST", "/api/properties/x/publish"), ctx({ id: "not-a-uuid" }));
    expect(res.status).toBe(404);
  });

  it("デモ操作: 取得元の賃料を変更できる（運用担当者以上）", async () => {
    const rec = await prisma.demoSourceRecord.findFirstOrThrow({ where: { source: "ATBB" } });
    setTestUser(users.viewer);
    expect((await patchSourceRecord(req("PATCH", `/api/demo/source-records/${rec.id}`, { rent: 70000 }), ctx({ id: rec.id }))).status).toBe(403);

    setTestUser(users.operator);
    const res = await patchSourceRecord(req("PATCH", `/api/demo/source-records/${rec.id}`, { rent: 70000 }), ctx({ id: rec.id }));
    expect(res.status).toBe(200);
    const updated = await prisma.demoSourceRecord.findUniqueOrThrow({ where: { id: rec.id } });
    expect(JSON.stringify(updated.raw)).toContain("7万円");
  });

  it("ヘルスチェックは認証不要で、機密情報を返さない", async () => {
    const res = await health();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(JSON.stringify(json)).not.toMatch(/postgres|password/i);
  });

  it("定期実行エンドポイントは CRON_SECRET で認証し、実行時刻を過ぎた自動化を登録する", async () => {
    const prev = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-cron-secret-0123456789";
    try {
      const call = (auth?: string) =>
        cronTick(new NextRequest(new URL("/api/cron/tick", "http://localhost:3000"), { headers: auth ? { authorization: auth } : {} }));
      expect((await call()).status).toBe(401);
      expect((await call("Bearer wrong-secret-0123456789xx")).status).toBe(401);

      await prisma.automationSetting.updateMany({ data: { enabled: false } });
      await prisma.automationSetting.update({ where: { jobType: "MONITOR_AVAILABILITY" }, data: { enabled: true, nextRunAt: new Date(Date.now() - 60_000) } });
      const res = await call("Bearer test-cron-secret-0123456789");
      expect(res.status).toBe(200);
      expect((await res.json()).enqueued).toBe(1);
      expect(await prisma.automationJob.count({ where: { type: "MONITOR_AVAILABILITY", trigger: "SCHEDULE" } })).toBe(1);
    } finally {
      process.env.CRON_SECRET = prev;
    }
  });

  it("CRON_SECRET が未設定の場合は定期実行エンドポイントを拒否する", async () => {
    const prev = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;
    try {
      const res = await cronTick(new NextRequest(new URL("/api/cron/tick", "http://localhost:3000"), { headers: { authorization: "Bearer " } }));
      expect(res.status).toBe(401);
    } finally {
      process.env.CRON_SECRET = prev;
    }
  });
});
