import {
  getEffectiveImageMime,
  SUPPORTED_MIME_TYPES,
} from "@/const/image-extensions.const";

export interface ImageValidationOptions {
  allowedFormats: readonly string[];
  maxFileSizeMB?: number | null;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  effectiveMime?: string;
}

/**
 * Validates an uploaded image file against allowed formats and size limits.
 */
export function validateImage(
  file: File,
  options: ImageValidationOptions,
): ValidationResult {
  if (file.size <= 0) {
    return {
      valid: false,
      error: `Empty file: “${file.name}” has 0 bytes.`,
    };
  }

  const allowed = new Set(options.allowedFormats.map((f) => f.toLowerCase()));
  const effective = getEffectiveImageMime(file);
  const normalizedBase = effective?.split(";")[0]?.trim().toLowerCase() ?? null;

  if (!effective || !normalizedBase || (!allowed.has(effective.toLowerCase()) && !allowed.has(normalizedBase))) {
    return {
      valid: false,
      error: `Unsupported format: ${file.type || "(unknown type)"} for “${file.name}”. Use a supported image type (${SUPPORTED_MIME_TYPES.length}+ MIME/extension pairs).`,
    };
  }

  if (typeof options.maxFileSizeMB === "number" && options.maxFileSizeMB > 0) {
    const maxSizeBytes = options.maxFileSizeMB * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      return {
        valid: false,
        error: `File too large: ${(file.size / (1024 * 1024)).toFixed(2)} MB (max ${options.maxFileSizeMB} MB)`,
      };
    }
  }

  return { valid: true, effectiveMime: normalizedBase };
}
