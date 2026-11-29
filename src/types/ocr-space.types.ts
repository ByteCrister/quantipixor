export interface OcrSpaceWord {
  WordText: string;
  Left: number;
  Top: number;
  Height: number;
  Width: number;
}

export interface OcrSpaceLine {
  LineText?: string;
  Words?: OcrSpaceWord[];
  MaxHeight?: number;
  MinTop?: number;
}

export interface OcrSpaceTextOverlay {
  Lines?: OcrSpaceLine[];
  HasOverlay?: boolean;
  Message?: string;
}

export interface OcrParsedResult {
  FileParseExitCode: number;
  ParsedText: string;
  ErrorMessage: string;
  ErrorDetails: string;
  TextOverlay?: OcrSpaceTextOverlay;
}

export interface OcrSuccessResponse {
  OCRExitCode: number;
  IsErroredOnProcessing: boolean;
  ParsedResults: OcrParsedResult[];
  ErrorMessage: string[];
  ErrorDetails: string;
  SearchablePDFURL: string;
  ProcessingTimeInMilliseconds: string;
}

export interface OcrErrorResponse {
  OCRExitCode: number;
  IsErroredOnProcessing: boolean;
  ErrorMessage: string[];
  ErrorDetails: string;
}

export type OcrApiResponse = OcrSuccessResponse | OcrErrorResponse;
