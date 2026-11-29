import {
  decodeRasterFileToImageData,
  encodeImageDataToFormat,
  type ConverterOutputMime,
  type MatteColorOption,
} from "./converterPipeline";

export type ConverterWorkerRequest =
  | {
      id: string;
      kind: "file";
      file: File;
      targetMime: ConverterOutputMime;
      quality: number;
      matteColor: MatteColorOption;
    }
  | {
      id: string;
      kind: "imageData";
      rgba: ArrayBuffer;
      width: number;
      height: number;
      targetMime: ConverterOutputMime;
      quality: number;
      matteColor: MatteColorOption;
    };

export type ConverterWorkerResponse =
  | {
      id: string;
      ok: true;
      buffer: ArrayBuffer;
      mime: ConverterOutputMime;
      width: number;
      height: number;
      hadAlpha: boolean;
      strategy: string;
    }
  | {
      id: string;
      ok: false;
      error: string;
    };

interface DedicatedWorkerScopeLike {
  onmessage: ((event: MessageEvent<ConverterWorkerRequest>) => void) | null;
  postMessage: (
    message: ConverterWorkerResponse,
    transfer?: Transferable[],
  ) => void;
}

const workerScope = self as unknown as DedicatedWorkerScopeLike;

workerScope.onmessage = async (event: MessageEvent<ConverterWorkerRequest>) => {
  const req = event.data;
  try {
    const imageData =
      req.kind === "file"
        ? await decodeRasterFileToImageData(req.file)
        : new ImageData(new Uint8ClampedArray(req.rgba), req.width, req.height);

    const result = await encodeImageDataToFormat(imageData, {
      targetMime: req.targetMime,
      quality: req.quality,
      matteColor: req.matteColor,
    });

    const payload: ConverterWorkerResponse = {
      id: req.id,
      ok: true,
      ...result,
    };
    workerScope.postMessage(payload, [result.buffer]);
  } catch (err) {
    const payload: ConverterWorkerResponse = {
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : "Conversion failed",
    };
    workerScope.postMessage(payload);
  }
};
