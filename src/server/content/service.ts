import type { Listing } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { now } from "@/server/clock";
import { logExecution } from "@/server/logging/logger";
import { getSetting } from "@/server/settings/system-settings";
import { composeListing, getTemplateOrDefault } from "@/server/templates/service";
import { AnthropicContentProvider } from "./anthropic-provider";
import { buildFacts } from "./facts";
import { MockContentProvider } from "./mock-provider";
import type { GeneratedContent, ListingContentProvider } from "./types";
import { validateContent } from "./validate";

export async function getContentProvider(): Promise<ListingContentProvider> {
  const ai = await getSetting("ai");
  const provider = process.env.AI_PROVIDER === "anthropic" ? "anthropic" : ai.provider;
  if (provider === "anthropic" && (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)) {
    return new AnthropicContentProvider();
  }
  return new MockContentProvider();
}

/** 編集・処理中で内容を書き換えてはいけない状態 */
const LOCKED_STATUSES = ["PUBLISHING", "UPDATING", "DEACTIVATE_PENDING"];

/**
 * 物件の掲載文を生成し、Listing に保存します（未作成なら DRAFT で作成）。
 * 投稿済みの掲載の内容を変更した場合は「更新待ち」になります。
 */
export async function generateListingContent(
  propertyId: string,
  opts: { templateId?: string | null; userId?: string | null; jobId?: string | null; reason?: string } = {},
): Promise<Listing> {
  const started = Date.now();
  const property = await prisma.property.findUnique({ where: { id: propertyId }, include: { listing: true, images: { orderBy: { sortOrder: "asc" } } } });
  if (!property) throw new NotFoundError("物件が見つかりません。");
  if (property.listing && LOCKED_STATUSES.includes(property.listing.status)) {
    throw new ConflictError("掲載が処理中のため、掲載文を再生成できません。");
  }
  const template = await getTemplateOrDefault(opts.templateId ?? property.listing?.templateId);
  const ai = await getSetting("ai");
  const facts = buildFacts(property);
  const options = { tone: ai.tone, maxTitleLength: ai.maxTitleLength };

  let provider = await getContentProvider();
  let content: GeneratedContent;
  try {
    content = await provider.generate(facts, options);
    const violations = validateContent(content, facts);
    if (violations.length) {
      await logExecution({
        operation: "AI_GENERATION",
        status: "WARNING",
        message: `物件ID #${property.displayId} の生成文に物件情報と一致しない表現があったため、テンプレート生成に切り替えました。`,
        propertyId,
        jobId: opts.jobId,
        metadata: { provider: provider.name, violations },
      });
      provider = new MockContentProvider();
      content = await provider.generate(facts, options);
    }
  } catch (err) {
    if (provider.name === "mock") throw err;
    await logExecution({
      operation: "AI_GENERATION",
      status: "WARNING",
      message: `AI プロバイダーでの生成に失敗したため、テンプレート生成に切り替えました（物件ID #${property.displayId}）。`,
      propertyId,
      jobId: opts.jobId,
      errorMessage: err instanceof Error ? err.message : String(err),
    });
    provider = new MockContentProvider();
    content = await provider.generate(facts, options);
  }

  const composed = composeListing(property, content, template);
  const ts = now();
  const imageUrls = property.images.map((i) => i.url);
  const existing = property.listing;

  const listing = await prisma.$transaction(async (tx) => {
    let saved: Listing;
    if (!existing) {
      saved = await tx.listing.create({
        data: {
          propertyId,
          templateId: template.id,
          title: composed.title,
          description: composed.description,
          highlights: content.highlights,
          equipmentSummary: content.equipmentSummary,
          accessInfo: content.accessInfo,
          rentalConditions: content.rentalConditions,
          imageUrls,
          status: "DRAFT",
          contentGeneratedAt: ts,
          generatorProvider: provider.name,
          createdAt: ts,
        },
      });
    } else {
      const becameStale = existing.status === "PUBLISHED";
      saved = await tx.listing.update({
        where: { id: existing.id },
        data: {
          templateId: template.id,
          title: composed.title,
          description: composed.description,
          highlights: content.highlights,
          equipmentSummary: content.equipmentSummary,
          accessInfo: content.accessInfo,
          rentalConditions: content.rentalConditions,
          imageUrls,
          contentGeneratedAt: ts,
          contentEditedAt: null,
          generatorProvider: provider.name,
          ...(becameStale ? { status: "UPDATE_PENDING", version: { increment: 1 } } : {}),
        },
      });
    }
    await tx.listingHistory.create({
      data: {
        listingId: saved.id,
        action: "GENERATE",
        fromStatus: existing?.status ?? null,
        toStatus: saved.status,
        message: `${opts.reason ?? "掲載文を生成しました"}（${provider.name === "mock" ? "テンプレート生成" : "AI生成"}・${template.name}）`,
        actorId: opts.userId ?? null,
        isSimulated: false,
        createdAt: ts,
      },
    });
    return saved;
  });

  await logExecution({
    operation: "AI_GENERATION",
    status: "SUCCESS",
    message: `物件ID #${property.displayId} の掲載タイトルと説明文を生成しました。`,
    propertyId,
    jobId: opts.jobId,
    durationMs: Date.now() - started,
    metadata: { provider: provider.name, templateId: template.id, title: composed.title },
  });
  return listing;
}
