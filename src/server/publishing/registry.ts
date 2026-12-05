import { MockJimotyPublisher } from "./mock-jimoty";
import type { JimotyPublisher } from "./types";

let override: JimotyPublisher | null = null;

/**
 * ジモティー連携の解決。実連携はジモティーが公式に提供・許諾する方法で実装し、
 * INTEGRATION_MODE=live のときに返すようにしてください（本リポジトリには含まれません）。
 */
export function getJimotyPublisher(): JimotyPublisher {
  if (override) return override;
  if ((process.env.INTEGRATION_MODE ?? "demo") !== "demo") {
    throw new Error("ジモティーの実連携は未実装です。公式に許諾された方法で実装してください。");
  }
  return new MockJimotyPublisher();
}

export function setJimotyPublisherOverride(p: JimotyPublisher | null) {
  override = p;
}
