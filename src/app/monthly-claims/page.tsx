import { requirePageUser } from "@/lib/page-auth";
import { getAvailableYears, getMonthlyClaimsSummary } from "@/lib/db";
import { MonthlyClaimsClient } from "@/components/MonthlyClaimsClient";

export const dynamic = "force-dynamic";

export default async function MonthlyClaimsPage() {
  const user = await requirePageUser();
  const years = await getAvailableYears();
  const initialYear = years[0] ?? new Date().getFullYear();
  const summary = await getMonthlyClaimsSummary(initialYear, null, user);

  return (
    <MonthlyClaimsClient
      user={user}
      initialSummary={summary}
      availableYears={years}
      initialYear={initialYear}
    />
  );
}
