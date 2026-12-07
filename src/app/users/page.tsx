import { requirePageAdmin } from "@/lib/page-auth";
import { listUsers } from "@/lib/db";
import { UsersClient } from "@/components/UsersClient";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const user = await requirePageAdmin();
  const users = await listUsers();

  return <UsersClient user={user} initialUsers={users} />;
}
