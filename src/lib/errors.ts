/** アプリケーション共通のエラー。message は利用者向けの日本語。 */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
    public readonly code = "APP_ERROR",
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "対象のデータが見つかりません。") {
    super(message, 404, "NOT_FOUND");
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "この操作を行う権限がありません。") {
    super(message, 403, "FORBIDDEN");
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "ログインが必要です。") {
    super(message, 401, "UNAUTHORIZED");
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409, "CONFLICT");
  }
}

export class RateLimitError extends AppError {
  constructor(message = "リクエストが多すぎます。しばらく待ってから再度お試しください。") {
    super(message, 429, "RATE_LIMITED");
  }
}

/** 外部連携の一時的な失敗（再試行で回復する可能性がある） */
export class TransientIntegrationError extends Error {
  readonly recoverable = true;
  constructor(message: string) {
    super(message);
    this.name = "TransientIntegrationError";
  }
}

/** 外部連携の入力検証エラー（再試行しても回復しない） */
export class IntegrationValidationError extends Error {
  readonly recoverable = false;
  constructor(message: string) {
    super(message);
    this.name = "IntegrationValidationError";
  }
}

export function isRecoverable(err: unknown): boolean {
  if (err instanceof TransientIntegrationError) return true;
  if (err instanceof IntegrationValidationError) return false;
  if (err instanceof AppError) return false;
  return true; // 不明なエラーは再試行可能とみなす
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
