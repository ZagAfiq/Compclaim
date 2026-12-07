import { requirePageUser } from "@/lib/page-auth";
import {
  listCategories,
  listComponents,
  listYearlyAllocations,
} from "@/lib/db";
import { CalculatorClient } from "@/components/CalculatorClient";

export const dynamic = "force-dynamic";

export default async function CalculatorPage() {
  const user = await requirePageUser();
  const [categories, components, allocations] = await Promise.all([
    listCategories(true),
    listComponents({ status: "active" }),
    listYearlyAllocations(),
  ]);

  return (
    <CalculatorClient
      user={user}
      categories={categories}
      components={components}
      initialAllocations={allocations}
    />
  );
}
