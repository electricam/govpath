import { NextResponse } from "next/server";

import { buildGovernmentAdoptionReport } from "@/lib/analysis/report";
import type { ReportInputMode } from "@/types/govpath";

export const runtime = "nodejs";

function readTextField(formData: FormData, fieldName: string) {
  const value = formData.get(fieldName);
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const mode = (readTextField(formData, "mode") || "pasted_text") as ReportInputMode;
    const websiteUrl = readTextField(formData, "websiteUrl");
    const rawText = readTextField(formData, "companyText");
    const uploadedDeckText = readTextField(formData, "pitchDeckText");
    const uploadedFile = formData.get("pitchDeck");

    if (uploadedFile instanceof File && uploadedFile.size > 0) {
      const fileName = uploadedFile.name.toLowerCase();
      const contentType = uploadedFile.type.toLowerCase();
      const looksLikePdf = fileName.endsWith(".pdf") || contentType.includes("pdf");

      if (!looksLikePdf) {
        return NextResponse.json(
          { error: "Pitch deck upload must be a PDF." },
          { status: 400 },
        );
      }

      if (!uploadedDeckText) {
        return NextResponse.json(
          {
            error:
              "GovPath received the PDF file, but pitch-deck text extraction did not complete in the browser. Try the upload again.",
          },
          { status: 400 },
        );
      }
    }

    const companyText = rawText;

    if (!companyText && !uploadedDeckText && !websiteUrl) {
      return NextResponse.json(
        { error: "Provide pasted company text or upload a pitch deck PDF." },
        { status: 400 },
      );
    }

    const report = await buildGovernmentAdoptionReport({
      companyText,
      uploadedDeckText,
      websiteUrl,
      inputMode:
        uploadedDeckText
          ? "uploaded_pdf"
          : websiteUrl && !companyText
            ? "website_url_stub"
            : mode,
    });

    return NextResponse.json({ report });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected GovPath analysis failure.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
