import { requirePageAdmin } from "@/lib/page-auth";
import { getSettings, listAuditLogs } from "@/lib/db";
import { SettingsClient } from "@/components/SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requirePageAdmin();
  const [settings, logs] = await Promise.all([
    getSettings(),
    listAuditLogs(100),
  ]);

  return (
    <SettingsClient
      user={user}
      initialSettings={settings}
      initialLogs={logs}
    />
  );
}
