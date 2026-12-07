import { requirePageUser } from "@/lib/page-auth";
import { getAvailableYears, getDashboardData } from "@/lib/db";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requirePageUser();
  const years = await getAvailableYears();
  const initialYear = years[0] ?? new Date().getFullYear();
  const initialData = await getDashboardData(initialYear, user);

  return (
    <DashboardClient
      user={user}
      initialData={initialData}
      availableYears={years}
    />
  );
}
