// src/app/api/v1/bg-remove/bria-rmbg/route.ts
import { NextRequest, NextResponse } from "next/server";
import { Client } from "@gradio/client";
import { checkRateLimit } from "@/lib/checkRateLimit";
import { getEffectiveImageMime } from "@/const/image-extensions.const";

const MAX_CLOUD_SIZE_MB = 5;
const REQUEST_TIMEOUT_MS = 35_000;

export async function GET() {
  return NextResponse.json(
    {
      available: Boolean(
        process.env.HF_RMBG_MODEL_NAME && process.env.HF_ACCESS_TOKEN,
      ),
    },
    { headers: { "Cache-Control": "private, max-age=60" } },
  );
}

/**
 * POST /api/v1/bg-remove/bria-rmbg
 *
 * Removes the background from an uploaded image using the optional BRIA RMBG 2.0
 * Hugging Face Gradio Space when configured.
 */
export async function POST(request: NextRequest) {
  const modelName = process.env.HF_RMBG_MODEL_NAME;
  const accessToken = process.env.HF_ACCESS_TOKEN;

  if (!modelName || !accessToken) {
    return NextResponse.json(
      {
        code: "CLOUD_NOT_CONFIGURED",
        error:
          "Cloud BRIA HD is not configured on this server. Use Local Browser AI mode instead.",
      },
      { status: 503 },
    );
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const userId = `ip:${ip}`;
  const purpose = "bg-remove";

  try {
    const [minuteAllowed, hourAllowed] = await Promise.all([
      checkRateLimit(purpose, userId, "minute"),
      checkRateLimit(purpose, userId, "hour"),
    ]);

    if (!minuteAllowed || !hourAllowed) {
      return NextResponse.json(
        {
          code: "RATE_LIMIT",
          error: "Rate limit exceeded. Please try again later.",
          retryAfter: !minuteAllowed ? 60 : 3600,
        },
        {
          status: 429,
          headers: {
            "Retry-After": (!minuteAllowed ? 60 : 3600).toString(),
          },
        },
      );
    }
  } catch (rateLimitError) {
    console.error(
      "[RateLimit] Error during rate limit check, failing open:",
      rateLimitError,
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { code: "MISSING_FILE", error: "Missing required field: 'file'" },
        { status: 400 },
      );
    }

    if (file.size <= 0) {
      return NextResponse.json(
        { code: "EMPTY_FILE", error: "Uploaded file is empty." },
        { status: 400 },
      );
    }

    if (file.size > MAX_CLOUD_SIZE_MB * 1024 * 1024) {
      return NextResponse.json(
        {
          code: "FILE_TOO_LARGE",
          error: `Cloud BRIA accepts images up to ${MAX_CLOUD_SIZE_MB} MB. Use Local AI mode for larger files.`,
        },
        { status: 413 },
      );
    }

    const effectiveMime = getEffectiveImageMime(file);
    if (!effectiveMime || !effectiveMime.startsWith("image/")) {
      return NextResponse.json(
        { code: "INVALID_TYPE", error: "Only valid image files are supported." },
        { status: 415 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const blob = new Blob([buffer], { type: effectiveMime });

    const client = await Client.connect(modelName, {
      token: accessToken as `hf_${string}`,
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      const id = setTimeout(() => {
        clearTimeout(id);
        reject(new Error("Background removal service timed out."));
      }, REQUEST_TIMEOUT_MS);
    });

    const result = (await Promise.race([
      client.predict("/remove_background", [blob]),
      timeoutPromise,
    ])) as { data: Array<{ url: string } | Blob> };

    const output = result.data?.[0];
    let imageBuffer: ArrayBuffer;

    if (output && typeof output === "object" && "url" in output) {
      const imageResponse = await fetch(output.url);
      if (!imageResponse.ok) {
        throw new Error(
          `Failed to fetch result image: ${imageResponse.statusText}`,
        );
      }
      imageBuffer = await imageResponse.arrayBuffer();
    } else if (output instanceof Blob) {
      imageBuffer = await output.arrayBuffer();
    } else {
      throw new Error("Unexpected result format received from Gradio client.");
    }

    return new NextResponse(new Uint8Array(imageBuffer), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "no-store",
      },
    });
  } catch (processingError) {
    console.error("[Background Removal] Processing failed:", processingError);

    const msg =
      processingError instanceof Error
        ? processingError.message
        : "Background removal failed.";
    const lower = msg.toLowerCase();

    if (
      lower.includes("memory") ||
      lower.includes("cuda") ||
      lower.includes("oom") ||
      lower.includes("zerogpu") ||
      lower.includes("quota") ||
      lower.includes("exceeded")
    ) {
      return NextResponse.json(
        {
          code: "OUT_OF_MEMORY",
          error:
            "The cloud GPU space is temporarily out of memory or capacity. Switch to Local Browser AI to finish immediately on your device.",
        },
        { status: 503 },
      );
    }

    if (lower.includes("timed out") || lower.includes("timeout")) {
      return NextResponse.json(
        {
          code: "TIMEOUT",
          error: "Cloud background removal timed out. Try again or use Local Browser AI.",
        },
        { status: 504 },
      );
    }

    return NextResponse.json(
      {
        code: "PROCESSING_FAILED",
        error: "Background removal failed on the upstream server.",
      },
      { status: 502 },
    );
  }
}
