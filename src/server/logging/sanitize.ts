/**
 * ログに秘密情報（パスワード、APIキー、セッションCookie等）を残さないためのサニタイザー。
 */
const SENSITIVE_KEY = /pass(word)?|secret|token|cookie|session|api[-_]?key|authorization|credential|private[-_]?key/i;
const SENSITIVE_VALUE: RegExp[] = [
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/g,
  /sk-[A-Za-z0-9\-_]{10,}/g,
  /(password|passwd|pwd|token|secret|api[-_]?key)=([^&\s]+)/gi,
  /postgres(ql)?:\/\/[^:\s]+:[^@\s]+@/gi,
  /redis:\/\/[^:\s]*:[^@\s]+@/gi,
];

export const REDACTED = "[REDACTED]";

export function redactString(value: string): string {
  let out = value;
  for (const pattern of SENSITIVE_VALUE) {
    out = out.replace(pattern, (match, key) => {
      if (typeof key === "string" && match.includes("=")) return `${key}=${REDACTED}`;
      if (match.startsWith("postgres") || match.startsWith("redis")) return match.replace(/:[^:@/]+@/, `:${REDACTED}@`);
      return REDACTED;
    });
  }
  return out;
}

export function sanitize<T>(value: T, depth = 0): T {
  if (depth > 8) return "[TRUNCATED]" as T;
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return redactString(value) as T;
  if (Array.isArray(value)) return value.map((v) => sanitize(v, depth + 1)) as T;
  if (value instanceof Date) return value;
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY.test(k) ? REDACTED : sanitize(v, depth + 1);
    }
    return out as T;
  }
  return value;
}
