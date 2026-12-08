import { requirePageUser } from "@/lib/page-auth";
import {
  getAvailableYears,
  getSettings,
  listCategories,
  queryClaimHistory,
} from "@/lib/db";
import { ClaimHistoryClient } from "@/components/ClaimHistoryClient";

export const dynamic = "force-dynamic";

export default async function ClaimHistoryPage() {
  const user = await requirePageUser();
  const [years, categories, initial, settings] = await Promise.all([
    getAvailableYears(),
    listCategories(false),
    queryClaimHistory({ page: 1, pageSize: 25 }, user),
    getSettings(),
  ]);

  return (
    <ClaimHistoryClient
      user={user}
      initialRows={initial.rows}
      initialTotal={initial.total}
      availableYears={years}
      categories={categories}
      allowStaffCancelOwn={settings.allow_staff_cancel_own === "true"}
    />
  );
}
