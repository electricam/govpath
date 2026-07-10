import { InputForm } from "@/components/input-form";
import { sourceManifest } from "@/lib/source-ingestion/manifest";

export default function Home() {
  return (
    <main className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <InputForm sourceDocuments={sourceManifest} />
      </div>
    </main>
  );
}
