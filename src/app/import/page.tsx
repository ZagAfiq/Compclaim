import { requirePageAdmin } from "@/lib/page-auth";
import { listComponents, listImportBatches } from "@/lib/db";
import { ImportClient } from "@/components/ImportClient";

export const dynamic = "force-dynamic";

export default async function ImportPage() {
  const user = await requirePageAdmin();
  const [components, batches] = await Promise.all([
    listComponents(),
    listImportBatches(),
  ]);

  return (
    <ImportClient
      user={user}
      components={components}
      initialBatches={batches}
    />
  );
}
