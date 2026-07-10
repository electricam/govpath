import path from "node:path";
import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";

import { getSourceDocument } from "@/lib/source-ingestion/manifest";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await context.params;
  const sourceDocument = getSourceDocument(decodeURIComponent(documentId));

  if (!sourceDocument) {
    return NextResponse.json({ error: "Source document not found." }, { status: 404 });
  }

  const filePath = path.join(process.cwd(), "data", "sources", sourceDocument.filename);
  const fileBuffer = await readFile(filePath);

  return new NextResponse(fileBuffer, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${sourceDocument.filename}"`,
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
