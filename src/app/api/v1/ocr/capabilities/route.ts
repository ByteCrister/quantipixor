import { NextResponse } from "next/server";

export interface OcrCapabilitiesResponse {
  local: true;
  ocrSpace: boolean;
  gemini: boolean;
  cloudflare: boolean;
}

/**
 * Exposes boolean availability of optional cloud OCR engines without revealing
 * credentials, allowing the client UI to hide or disable unconfigured cloud options.
 */
export async function GET() {
  const capabilities: OcrCapabilitiesResponse = {
    local: true,
    ocrSpace: Boolean(process.env.OCR_SPACE_API_KEY),
    gemini: Boolean(
      process.env.GEMINI_API_KEY_1 ||
        process.env.GEMINI_API_KEY_2 ||
        process.env.GEMINI_API_KEY_3 ||
        process.env.GEMINI_API_KEY_4,
    ),
    cloudflare: Boolean(
      process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN,
    ),
  };

  return NextResponse.json(capabilities, {
    headers: { "Cache-Control": "private, max-age=60" },
  });
}
