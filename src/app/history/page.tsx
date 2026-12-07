import { requirePageUser } from "@/lib/page-auth";
import {
  getAvailableYears,
  listCategories,
  queryClaimHistory,
} from "@/lib/db";
import { ClaimHistoryClient } from "@/components/ClaimHistoryClient";

export const dynamic = "force-dynamic";

export default async function ClaimHistoryPage() {
  const user = await requirePageUser();
  const [years, categories, initial] = await Promise.all([
    getAvailableYears(),
    listCategories(false),
    queryClaimHistory({ page: 1, pageSize: 25 }, user),
  ]);

  return (
    <ClaimHistoryClient
      user={user}
      initialRows={initial.rows}
      initialTotal={initial.total}
      availableYears={years}
      categories={categories}
    />
  );
}
