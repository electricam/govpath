type PdfTextItem = {
  str?: string;
};

const MAX_PITCH_DECK_TEXT_LENGTH = 150_000;

let workerConfigured = false;

function configureWorker(pdfjs: {
  GlobalWorkerOptions: { workerSrc: string };
  version: string;
}) {
  if (workerConfigured) {
    return;
  }

  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/legacy/build/pdf.worker.min.mjs`;
  workerConfigured = true;
}

function normalizeExtractedText(value: string) {
  return value.replace(/\u0000/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

export async function extractPitchDeckText(file: File) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  configureWorker(pdfjs);

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data, useWorkerFetch: true });
  const pdf = await loadingTask.promise;
  const pages: string[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const pageText = (textContent.items as PdfTextItem[])
      .map((item) => item.str?.trim() || "")
      .filter(Boolean)
      .join(" ");

    if (pageText) {
      pages.push(pageText);
    }
  }

  return normalizeExtractedText(pages.join("\n\n")).slice(0, MAX_PITCH_DECK_TEXT_LENGTH);
}
