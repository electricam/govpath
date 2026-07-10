import manifest from "@/data/source-manifest.json";
import type { SourceDocument } from "@/types/govpath";

export const sourceManifest = manifest as SourceDocument[];

export function getSourceDocument(documentId: string) {
  return sourceManifest.find((document) => document.id === documentId);
}
