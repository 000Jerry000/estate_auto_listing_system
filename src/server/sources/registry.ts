import type { SourceCode } from "@/generated/prisma/enums";
import { MockATBBAdapter } from "./mock-atbb";
import { MockITANDIAdapter } from "./mock-itandi";
import type { PropertySourceAdapter } from "./types";

/**
 * 取得元アダプターの解決。
 * INTEGRATION_MODE=live で実連携アダプターに差し替える想定です。実連携は各社から正式に
 * 許諾された API・データ提供契約に基づいて実装する必要があり、本リポジトリには含まれません。
 */
const factories: Record<SourceCode, () => PropertySourceAdapter> = {
  ATBB: () => new MockATBBAdapter(),
  ITANDI: () => new MockITANDIAdapter(),
};

const overrides = new Map<SourceCode, PropertySourceAdapter>();

export function getSourceAdapter(code: SourceCode): PropertySourceAdapter {
  const override = overrides.get(code);
  if (override) return override;
  if ((process.env.INTEGRATION_MODE ?? "demo") !== "demo") {
    throw new Error(`${code} の実連携アダプターは未実装です。正式に許諾された連携方法で実装してください。`);
  }
  return factories[code]();
}

/** テスト用: アダプターを差し替えます */
export function setSourceAdapterOverride(code: SourceCode, adapter: PropertySourceAdapter | null) {
  if (adapter) overrides.set(code, adapter);
  else overrides.delete(code);
}

export const SOURCE_CODES: SourceCode[] = ["ATBB", "ITANDI"];
