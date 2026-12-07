import { requirePageUser } from "@/lib/page-auth";
import {
  getAvailableYears,
  getMonthlyClaimsSummary,
  listYearlyAllocations,
  queryClaimHistory,
} from "@/lib/db";
import { ReportsClient } from "@/components/ReportsClient";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await requirePageUser();
  const years = await getAvailableYears();
  const initialYear = years[0] ?? new Date().getFullYear();
  const [allocations, monthly, historyResult] = await Promise.all([
    listYearlyAllocations({ year: initialYear }),
    getMonthlyClaimsSummary(initialYear, null, user),
    queryClaimHistory({ year: initialYear, page: 1, pageSize: 200 }, user),
  ]);

  return (
    <ReportsClient
      user={user}
      availableYears={years}
      initialYear={initialYear}
      initialAllocations={allocations}
      initialMonthly={monthly}
      initialHistory={historyResult.rows}
    />
  );
}
