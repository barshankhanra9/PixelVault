import type * as PdfJsType from 'pdfjs-dist';

let configuredPromise: Promise<typeof PdfJsType> | null = null;

/**
 * Dynamically loads pdfjs-dist and binds its local bundled worker so the initial
 * PixelVault bundle stays under 1.5s on budget phones and works 100% offline.
 */
export async function loadPdfJs(): Promise<typeof PdfJsType> {
  if (!configuredPromise) {
    configuredPromise = (async () => {
      const [pdfjsLib, workerModule] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
      return pdfjsLib;
    })();
  }
  return configuredPromise;
}
