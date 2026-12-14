/** Shared token for /api/ocr, injected from OCR_ACCESS_TOKEN at build time (vite.config.ts). Not a secret. */
declare const __OCR_ACCESS_TOKEN__: string;

interface ImportMetaEnv {
  /** Origin of the OCR server if it isn't the app's own origin, e.g. https://ocr.example.com */
  readonly VITE_OCR_API_URL?: string;
}
