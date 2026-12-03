import {
  generateFaviconArtifactsFromMasters,
  type MasterBuffersInput,
  type WorkerFaviconResultPayload,
} from "./faviconPipeline";

export interface FaviconWorkerRequest extends MasterBuffersInput {
  id: number;
}

export type FaviconWorkerResponse =
  | {
      type: "success";
      id: number;
      result: WorkerFaviconResultPayload;
    }
  | {
      type: "error";
      id: number;
      error: string;
    };

self.addEventListener(
  "message",
  async (event: MessageEvent<FaviconWorkerRequest>) => {
    const { id, ...input } = event.data;
    try {
      const result = await generateFaviconArtifactsFromMasters(input);
      const transfers: Transferable[] = [
        result.zipBuffer,
        ...result.files.map((f) => f.buffer),
        ...result.previews.map((p) => p.buffer),
        ...(result.iosPreviewBuffer ? [result.iosPreviewBuffer] : []),
      ];

      const response: FaviconWorkerResponse = {
        type: "success",
        id,
        result,
      };
      (self as unknown as Worker).postMessage(response, transfers);
    } catch (err) {
      const response: FaviconWorkerResponse = {
        type: "error",
        id,
        error:
          err instanceof Error ? err.message : "Favicon worker failed to build package.",
      };
      self.postMessage(response);
    }
  },
);
