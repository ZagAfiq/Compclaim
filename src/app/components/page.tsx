import { requirePageUser } from "@/lib/page-auth";
import { listCategories, listComponents, listEquipmentModels } from "@/lib/db";
import { ComponentsClient } from "@/components/ComponentsClient";

export const dynamic = "force-dynamic";

export default async function ComponentsPage() {
  const user = await requirePageUser();
  const [categories, components, models] = await Promise.all([
    listCategories(false),
    listComponents(),
    listEquipmentModels(),
  ]);

  return (
    <ComponentsClient
      user={user}
      initialCategories={categories}
      initialComponents={components}
      initialModels={models}
    />
  );
}
