"use client";

import { useState } from "react";
import { LoaderCircle, Search } from "lucide-react";

import { MethodologyCard } from "@/components/methodology-card";
import { ResultsDashboard } from "@/components/results-dashboard";
import { SourceLibrary } from "@/components/source-library";
import type { GovernmentAdoptionReport, SourceDocument } from "@/types/govpath";

type Props = {
  sourceDocuments: SourceDocument[];
};

async function requestReport(formData: FormData) {
  const response = await fetch("/api/report", {
    method: "POST",
    body: formData,
  });

  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    const text = await response.text();
    throw new Error(
      response.ok
        ? "GovPath returned an unexpected non-JSON response."
        : `Upload failed before a JSON response was returned. ${text.slice(0, 140)}`,
    );
  }

  const payload = (await response.json()) as {
    error?: string;
    report?: GovernmentAdoptionReport;
  };

  if (!response.ok || !payload.report) {
    throw new Error(payload.error || "Unable to generate a GovPath report.");
  }

  return payload.report;
}

export function InputForm({ sourceDocuments }: Props) {
  const [companyText, setCompanyText] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [pitchDeck, setPitchDeck] = useState<File | null>(null);
  const [report, setReport] = useState<GovernmentAdoptionReport | null>(null);
  const [error, setError] = useState("");
  const [isPending, setIsPending] = useState(false);

  const methodologyNotes = [
    "GovPath uses retrieval over local source PDFs and ranks passages before generating any recommendation.",
    "The report never invents agencies, program offices, budget lines, or contact details.",
    "If evidence is missing, the result explicitly says so instead of guessing.",
    "The DoW Directory disclaimer is surfaced because it is not an official U.S. government publication.",
  ];

  async function runAnalysis() {
    setError("");
    setIsPending(true);
    try {
      const formData = new FormData();
      formData.set("mode", "pasted_text");
      formData.set("companyText", companyText);
      formData.set("websiteUrl", websiteUrl);

      if (pitchDeck) {
        formData.set("pitchDeck", pitchDeck);

        const { extractPitchDeckText } = await import("@/lib/source-ingestion/browser-pdf");
        const extractedText = await extractPitchDeckText(pitchDeck);

        if (!extractedText) {
          throw new Error(
            "This PDF uploaded successfully, but GovPath could not extract readable text from it. Try a text-based export instead of a scanned or image-only deck.",
          );
        }

        formData.set("pitchDeckText", extractedText);
      }

      const nextReport = await requestReport(formData);
      setReport(nextReport);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Unexpected analysis failure.");
    } finally {
      setIsPending(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAnalysis();
  }

  return (
    <div className="space-y-10">
      <section className="surface-card rounded-[2rem] p-6 sm:p-8">
        <div className="grid gap-8 xl:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="section-title">GovPath</p>
            <h1 className="mt-3 max-w-4xl text-4xl font-semibold tracking-tight text-white sm:text-5xl">
              Map startups to government adoption pathways using source-grounded defense documents.
            </h1>
            <p className="mt-5 max-w-3xl text-lg leading-8 text-slate-200">
              Paste a company description, upload a pitch deck, or stage a future website URL
              workflow. GovPath only recommends offices, budget themes, and stakeholders backed by
              retrieved passages from the approved PDF set.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {["Source-grounded only", "No API key required", "Pitch deck upload ready"].map(
                (item) => (
                <span
                  key={item}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-slate-200"
                >
                  {item}
                </span>
                ),
              )}
            </div>
          </div>

          <div className="rounded-[1.75rem] border border-[var(--line-strong)] bg-[rgba(13,30,52,0.86)] p-5">
            <p className="text-sm font-medium tracking-[0.22em] text-[var(--accent)] uppercase">
              Research-use disclaimer
            </p>
            <p className="mt-4 text-sm leading-7 text-slate-200">
              This tool is for research and interview demo purposes only. It does not guarantee
              procurement eligibility, funding availability, or official government endorsement.
              Verify all findings before outreach.
            </p>
            <div className="mt-5 rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm font-semibold text-white">Input priority for the MVP</p>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                Pasted company text and pitch-deck PDFs are fully supported. Website URL analysis is
                visible in the form but intentionally stubbed until crawling is added.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-8 xl:grid-cols-[1.15fr_0.85fr]">
        <form onSubmit={handleSubmit} className="surface-card rounded-[2rem] p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <Search className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <p className="section-title">Input Form</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">Submit a company profile</h2>
            </div>
          </div>

          <div className="mt-6 grid gap-5">
            <label className="grid gap-2">
              <span className="text-sm font-medium text-slate-200">Company website URL</span>
              <input
                value={websiteUrl}
                onChange={(event) => setWebsiteUrl(event.target.value)}
                placeholder="https://example.com"
                className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none transition focus:border-[var(--accent)]"
              />
              <span className="text-xs text-slate-400">
                Visible in the UX, but crawling is stubbed in this MVP.
              </span>
            </label>

            <label className="grid gap-2">
              <span className="text-sm font-medium text-slate-200">Pasted company description</span>
              <textarea
                value={companyText}
                onChange={(event) => setCompanyText(event.target.value)}
                placeholder="Paste company overview, product description, target users, deployment context, and defense relevance."
                rows={10}
                className="rounded-[1.5rem] border border-white/10 bg-white/5 px-4 py-3 text-sm leading-6 text-white outline-none transition focus:border-[var(--accent)]"
              />
            </label>

            <label className="grid gap-2">
              <span className="text-sm font-medium text-slate-200">Pitch deck PDF upload</span>
              <input
                type="file"
                accept="application/pdf"
                onChange={(event) => setPitchDeck(event.target.files?.[0] ?? null)}
                className="rounded-2xl border border-dashed border-white/15 bg-white/5 px-4 py-3 text-sm text-slate-200 file:mr-4 file:rounded-full file:border-0 file:bg-white/10 file:px-4 file:py-2 file:text-sm file:text-white"
              />
              <span className="text-xs text-slate-400">
                Uploaded decks are used to extract company context. They are not treated as
                authoritative government sources.
              </span>
            </label>
          </div>

          {error ? (
            <div className="mt-5 rounded-2xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
              {error}
            </div>
          ) : null}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-[#a2d5ff] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isPending ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Generate report
            </button>
          </div>
        </form>

        <MethodologyCard notes={methodologyNotes} />
      </section>

      {report ? <ResultsDashboard report={report} /> : null}

      <SourceLibrary documents={sourceDocuments} />
    </div>
  );
}
