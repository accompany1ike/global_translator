export type ApiErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "TENANT_MISMATCH"
  | "QUOTA_EXCEEDED"
  | "NOT_FOUND"
  | "DUPLICATE_JOB"
  | "REPO_SYNCING"
  | "VALIDATION_ERROR"
  | "INTERNAL_ERROR";

export class ApiError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    message: string,
    public readonly status: number,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const unauthorized = () =>
  new ApiError("UNAUTHORIZED", "Authentication required", 401);

export const notFound = (msg = "Resource not found") =>
  new ApiError("NOT_FOUND", msg, 404);

export const forbidden = (msg = "Forbidden") =>
  new ApiError("FORBIDDEN", msg, 403);

export const tenantMismatch = () =>
  new ApiError("TENANT_MISMATCH", "Resource not found", 403);

export const quotaExceeded = () =>
  new ApiError("QUOTA_EXCEEDED", "Repository limit reached", 403);

export const repoSyncing = () =>
  new ApiError("REPO_SYNCING", "Repository is already syncing", 409);

export const duplicateJob = () =>
  new ApiError("DUPLICATE_JOB", "Sync job already in progress", 409);

export const validationError = (
  message: string,
  details?: Record<string, unknown>,
) => new ApiError("VALIDATION_ERROR", message, 422, details);
