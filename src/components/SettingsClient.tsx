"use client";

import React, { useState } from "react";
import { CheckCircle2, Save } from "lucide-react";
import { AppShell } from "./AppShell";
import { Badge, Button, Card, CardHeader, Input, Select } from "./ui";
import type {
  AuditLogRecord,
  SystemSettingsMap,
  UserProfile,
} from "@/lib/types";

export function SettingsClient({
  user,
  initialSettings,
  initialLogs,
}: {
  user: UserProfile;
  initialSettings: SystemSettingsMap;
  initialLogs: AuditLogRecord[];
}) {
  const [settings, setSettings] = useState<SystemSettingsMap>(initialSettings);
  const [logs, setLogs] = useState<AuditLogRecord[]>(initialLogs);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        const json = await res.json();
        setSettings(json.settings);
        setSavedNotice(true);
        const logRes = await fetch("/api/audit-logs?limit=100");
        if (logRes.ok) setLogs((await logRes.json()).logs);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="System Settings & Audit Trail"
      subtitle="Configure operational policies (Section 17) and review immutable activity logs (FR-13)"
    >
      <div className="space-y-6">
        <Card>
          <CardHeader
            title="Operational & Permission Policies"
            subtitle="Changes take effect immediately across server APIs and are recorded in the audit log"
          />
          <form onSubmit={handleSave} className="space-y-4 p-5">
            {savedNotice && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                System settings updated and audited.
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Staff Claim Visibility Scope (PRD Q1)"
                value={settings.staff_claim_visibility}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    staff_claim_visibility: e.target.value as "all" | "own",
                  })
                }
              >
                <option value="all">
                  Staff can view all organizational claims
                </option>
                <option value="own">
                  Staff can view only their own claims
                </option>
              </Select>

              <Select
                label="Staff Self-Cancellation Policy (PRD Q3)"
                value={settings.allow_staff_cancel_own}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    allow_staff_cancel_own: e.target.value as "true" | "false",
                  })
                }
              >
                <option value="false">
                  Restricted to Admin only (Recommended)
                </option>
                <option value="true">
                  Allow Staff to cancel their own claims
                </option>
              </Select>

              <Input
                label="Claim Reference Prefix (PRD Q5)"
                value={settings.claim_reference_prefix}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    claim_reference_prefix: e.target.value.toUpperCase(),
                  })
                }
              />

              <Input
                label="Low Balance Alert Threshold (%)"
                type="number"
                min="1"
                max="100"
                value={settings.low_balance_threshold_pct}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    low_balance_threshold_pct: e.target.value,
                  })
                }
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save Policy Settings"}
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader
            title="Audit Trail (Latest 100 Events)"
            subtitle="Read-only log of master data changes, allocations, claim corrections/cancellations, imports, and role updates"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Record</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-500">
                      {log.created_at}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {log.user_name}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone="navy">{log.action}</Badge>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">
                      {log.record_type}#{log.record_id}
                    </td>
                    <td className="max-w-md truncate px-4 py-2.5 text-slate-600">
                      {log.details_json || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
