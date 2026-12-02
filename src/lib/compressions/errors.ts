export type DocumentErrorCode =
  | "PASSWORD_REQUIRED"
  | "INVALID_PASSWORD"
  | "CORRUPTED"
  | "UNSUPPORTED"
  | "MEMORY_LIMIT";

export class DocumentCompressionError extends Error {
  public readonly code: DocumentErrorCode;

  constructor(code: DocumentErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "DocumentCompressionError";
    this.code = code;
  }
}

export function isDocumentCompressionError(
  err: unknown,
): err is DocumentCompressionError {
  return err instanceof DocumentCompressionError;
}

export function extractDocumentErrorCode(
  err: unknown,
): DocumentErrorCode | undefined {
  if (err instanceof DocumentCompressionError) return err.code;
  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    typeof (err as { code?: unknown }).code === "string"
  ) {
    const code = (err as { code: string }).code;
    if (
      code === "PASSWORD_REQUIRED" ||
      code === "INVALID_PASSWORD" ||
      code === "CORRUPTED" ||
      code === "UNSUPPORTED" ||
      code === "MEMORY_LIMIT"
    ) {
      return code;
    }
  }
  return undefined;
}
