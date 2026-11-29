import { runCompressionPipeline } from "./codecPipeline";

export interface WorkerCompressRequest {
  id: string;
  file: File;
  quality: number;
}

export interface WorkerCompressResponse {
  id: string;
  ok: true;
  buffer: ArrayBuffer;
  mime: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  strategy: string;
}

export interface WorkerErrorResponse {
  id: string;
  ok: false;
  error: string;
}

export type WorkerMessageOut = WorkerCompressResponse | WorkerErrorResponse;

interface DedicatedWorkerScopeLike {
  onmessage: ((event: MessageEvent<WorkerCompressRequest>) => void) | null;
  postMessage: (message: WorkerMessageOut, transfer?: Transferable[]) => void;
}

const workerScope = self as unknown as DedicatedWorkerScopeLike;

workerScope.onmessage = async (event: MessageEvent<WorkerCompressRequest>) => {
  const { id, file, quality } = event.data;
  try {
    const result = await runCompressionPipeline(file, quality);
    const payload: WorkerCompressResponse = {
      id,
      ok: true,
      ...result,
    };
    workerScope.postMessage(payload, [result.buffer]);
  } catch (err) {
    const payload: WorkerErrorResponse = {
      id,
      ok: false,
      error: err instanceof Error ? err.message : "Compression failed",
    };
    workerScope.postMessage(payload);
  }
};
