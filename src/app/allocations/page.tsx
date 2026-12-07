import { requirePageUser } from "@/lib/page-auth";
import {
  getAvailableYears,
  listCategories,
  listComponents,
  listYearlyAllocations,
} from "@/lib/db";
import { AllocationsClient } from "@/components/AllocationsClient";

export const dynamic = "force-dynamic";

export default async function AllocationsPage() {
  const user = await requirePageUser();
  const years = await getAvailableYears();
  const initialYear = years[0] ?? new Date().getFullYear();
  const [allocations, categories, components] = await Promise.all([
    listYearlyAllocations({ year: initialYear }),
    listCategories(true),
    listComponents({ status: "active" }),
  ]);

  return (
    <AllocationsClient
      user={user}
      initialAllocations={allocations}
      categories={categories}
      components={components}
      availableYears={years}
      initialYear={initialYear}
    />
  );
}
