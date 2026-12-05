import { prisma } from "@/lib/db";
import { IntegrationValidationError, TransientIntegrationError } from "@/lib/errors";
import { now } from "@/server/clock";
import { consumeFailPublishToken } from "@/server/settings/system-settings";
import { mockLatency } from "@/server/sources/mock-common";
import type { JimotyListingPayload, JimotyListingResult, JimotyPublisher } from "./types";

const TITLE_MAX = 60;
const BODY_MAX = 5000;
const MAX_IMAGES = 10;

/**
 * 模擬ジモティー投稿（デモ用）。実際のジモティーには一切送信しません。
 * DemoJimotyListing テーブルに掲載を記録し、実サービスに近い入力検証を行います。
 */
export class MockJimotyPublisher implements JimotyPublisher {
  readonly name = "模擬ジモティー";
  readonly isSimulated = true;

  async authenticate() {
    await mockLatency();
    return { ok: true, message: "模擬ジモティーに接続しました（デモモード・実際の投稿は行われません）" };
  }

  private validate(p: JimotyListingPayload) {
    if (!p.title.trim()) throw new IntegrationValidationError("タイトルが空です。");
    if (p.title.length > TITLE_MAX) throw new IntegrationValidationError(`タイトルは${TITLE_MAX}文字以内にしてください（現在${p.title.length}文字）。`);
    if (!p.body.trim()) throw new IntegrationValidationError("本文が空です。");
    if (p.body.length > BODY_MAX) throw new IntegrationValidationError(`本文は${BODY_MAX}文字以内にしてください。`);
    if (p.imageUrls.length === 0) throw new IntegrationValidationError("画像が1枚以上必要です。物件画像を登録してから再投稿してください。");
    if (p.imageUrls.length > MAX_IMAGES) throw new IntegrationValidationError(`画像は${MAX_IMAGES}枚までです。`);
    if (p.price <= 0) throw new IntegrationValidationError("価格（賃料）が不正です。");
  }

  private async maybeFail() {
    if (await consumeFailPublishToken()) {
      throw new TransientIntegrationError("模擬ジモティーへの接続がタイムアウトしました（デモ設定による失敗シミュレーション）。");
    }
  }

  async createListing(payload: JimotyListingPayload, idempotencyKey: string): Promise<JimotyListingResult> {
    this.validate(payload);
    await mockLatency(3);
    const existing = await prisma.demoJimotyListing.findUnique({ where: { idempotencyKey } });
    if (existing) return toResult(existing);
    await this.maybeFail();
    const ts = now();
    const externalId = await nextExternalId();
    const row = await prisma.demoJimotyListing.create({
      data: {
        externalId,
        idempotencyKey,
        title: payload.title,
        body: payload.body,
        price: payload.price,
        area: payload.area,
        imageUrls: payload.imageUrls,
        status: "active",
        createdAt: ts,
        updatedAt: ts,
      },
    });
    return toResult(row);
  }

  async updateListing(externalId: string, payload: JimotyListingPayload): Promise<JimotyListingResult> {
    this.validate(payload);
    await mockLatency(2);
    await this.maybeFail();
    const row = await prisma.demoJimotyListing.findUnique({ where: { externalId } });
    if (!row || row.status === "deleted") throw new IntegrationValidationError(`掲載 ${externalId} が見つかりません。`);
    const updated = await prisma.demoJimotyListing.update({
      where: { externalId },
      data: { title: payload.title, body: payload.body, price: payload.price, area: payload.area, imageUrls: payload.imageUrls, updatedAt: now() },
    });
    return toResult(updated);
  }

  async deactivateListing(externalId: string): Promise<JimotyListingResult> {
    await mockLatency(2);
    const row = await prisma.demoJimotyListing.findUnique({ where: { externalId } });
    if (!row) throw new IntegrationValidationError(`掲載 ${externalId} が見つかりません。`);
    if (row.status !== "active") return toResult(row); // 冪等
    const updated = await prisma.demoJimotyListing.update({ where: { externalId }, data: { status: "closed", updatedAt: now() } });
    return toResult(updated);
  }

  async deleteListing(externalId: string): Promise<JimotyListingResult> {
    await mockLatency(2);
    const row = await prisma.demoJimotyListing.findUnique({ where: { externalId } });
    if (!row) throw new IntegrationValidationError(`掲載 ${externalId} が見つかりません。`);
    const updated = await prisma.demoJimotyListing.update({ where: { externalId }, data: { status: "deleted", updatedAt: now() } });
    return toResult(updated);
  }

  async getListingStatus(externalId: string): Promise<JimotyListingResult> {
    await mockLatency();
    const row = await prisma.demoJimotyListing.findUnique({ where: { externalId } });
    if (!row) return { externalId, url: null, status: "deleted", simulated: true };
    return toResult(row);
  }
}

async function nextExternalId() {
  const count = await prisma.demoJimotyListing.count();
  return `DEMO-JMT-${String(8100000 + count + 1)}`;
}

function toResult(row: { externalId: string; status: string }): JimotyListingResult {
  return {
    externalId: row.externalId,
    url: null, // 模擬掲載のため実在しない URL は返さない
    status: row.status as JimotyListingResult["status"],
    simulated: true,
  };
}
