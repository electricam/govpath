export function buildSourceDocumentHref(documentId: string, pageNumber?: number) {
  const baseHref = `/api/source-document/${encodeURIComponent(documentId)}`;
  return pageNumber ? `${baseHref}#page=${pageNumber}` : baseHref;
}
