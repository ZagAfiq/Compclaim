"use client";

import React, { useState } from "react";
import { Ban, Edit2, Eye, Search } from "lucide-react";
import { AppShell } from "./AppShell";
import { Badge, Button, Card, Input, Modal, Select } from "./ui";
import { formatRM } from "@/lib/calculations";
import {
  CLAIM_TYPES,
  type Category,
  type ClaimHistoryRow,
  type ClaimType,
  type UserProfile,
} from "@/lib/types";

export function ClaimHistoryClient({
  user,
  initialRows,
  initialTotal,
  availableYears,
  categories,
  allowStaffCancelOwn = false,
}: {
  user: UserProfile;
  initialRows: ClaimHistoryRow[];
  initialTotal: number;
  availableYears: number[];
  categories: Category[];
  allowStaffCancelOwn?: boolean;
}) {
  const isAdmin = user.role === "admin";
  const [rows, setRows] = useState<ClaimHistoryRow[]>(initialRows);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [year, setYear] = useState("all");
  const [categoryId, setCategoryId] = useState("all");
  const [claimType, setClaimType] = useState("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  const [detailRow, setDetailRow] = useState<ClaimHistoryRow | null>(null);
  const [actionRow, setActionRow] = useState<ClaimHistoryRow | null>(null);
  const [actionMode, setActionMode] = useState<"correct" | "cancel">("correct");
  const [actionForm, setActionForm] = useState({
    claim_date: "",
    claim_type: "Pertukaran" as ClaimType,
    quantity: "1",
    notes: "",
    reason: "",
  });
  const [actionError, setActionError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function fetchHistory(nextPage = 1) {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        pageSize: String(pageSize),
      });
      if (year !== "all") params.set("year", year);
      if (categoryId !== "all") params.set("categoryId", categoryId);
      if (claimType !== "all") params.set("claimType", claimType);
      if (status !== "all") params.set("status", status);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/claims?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setRows(json.rows);
        setTotal(json.total);
        setPage(nextPage);
      }
    } finally {
      setLoading(false);
    }
  }

  function openAction(row: ClaimHistoryRow, mode: "correct" | "cancel") {
    setActionRow(row);
    setActionMode(mode);
    setActionForm({
      claim_date: row.claim_date,
      claim_type: row.claim_type,
      quantity: String(row.quantity),
      notes: row.notes || "",
      reason: "",
    });
    setActionError(null);
  }

  async function submitAction(e: React.FormEvent) {
    e.preventDefault();
    if (!actionRow || saving) return;
    setSaving(true);
    setActionError(null);
    setFeedback(null);
    try {
      const payload =
        actionMode === "cancel"
          ? { action: "cancel", reason: actionForm.reason }
          : {
              action: "correct",
              claim_date: actionForm.claim_date,
              claim_type: actionForm.claim_type,
              quantity: Number(actionForm.quantity),
              notes: actionForm.notes || null,
              reason: actionForm.reason,
            };

      const res = await fetch(`/api/claims/${actionRow.claim_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Failed to update claim");
        return;
      }
      const ref = actionRow.reference;
      setActionRow(null);
      setFeedback(
        actionMode === "cancel"
          ? `Claim ${ref} has been cancelled and its shared yearly balance recalculated.`
          : `Claim ${ref} has been corrected and audited.`
      );
      await fetchHistory(page);
    } finally {
      setSaving(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <AppShell
      user={user}
      title="Claim History"
      subtitle="Searchable historical claims with preserved unit price snapshots and auditable Admin corrections"
    >
      <div className="space-y-4">
        {feedback && (
          <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-emerald-600 hover:text-emerald-900"
            >
              ✕
            </button>
          </div>
        )}
        <Card className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search reference, component, or submitter..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") fetchHistory(1);
                }}
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-navy-600 focus:outline-none"
              />
            </div>
            <Select value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="all">All Years</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
            <Select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              value={claimType}
              onChange={(e) => setClaimType(e.target.value)}
            >
              <option value="all">All Types</option>
              {CLAIM_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
            <div className="flex gap-2">
              <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="cancelled">Cancelled</option>
              </Select>
              <Button size="sm" onClick={() => fetchHistory(1)}>
                Filter
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Claim Date</th>
                  <th className="px-4 py-3">Component</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Unit Price</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Submitted By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-4 py-8 text-center text-xs text-slate-500"
                    >
                      {loading ? "Loading claims..." : "No matching claims found."}
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.item_id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-navy-800">
                        {r.reference}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {r.claim_date}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-slate-900">
                          {r.component_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {r.component_code} · {r.category_name}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            r.claim_type === "Pertukaran"
                              ? "navy"
                              : r.claim_type === "Dummy"
                              ? "blue"
                              : "amber"
                          }
                        >
                          {r.claim_type}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-medium">
                        {r.quantity}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-slate-600">
                        {formatRM(r.unit_price_snapshot)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-navy-900">
                        {formatRM(r.total_amount)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={r.status === "active" ? "green" : "red"}
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {r.created_by_name}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDetailRow(r)}
                            title="View Details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {r.status === "active" &&
                            (isAdmin ||
                              (allowStaffCancelOwn &&
                                r.created_by === user.id)) && (
                              <>
                                {isAdmin && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => openAction(r, "correct")}
                                    title="Correct Claim"
                                  >
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={() => openAction(r, "cancel")}
                                  title="Cancel Claim"
                                >
                                  <Ban className="h-3.5 w-3.5" /> Cancel
                                </Button>
                              </>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
            <span>
              Showing {rows.length} of {total} claim records (Page {page} of{" "}
              {totalPages})
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => fetchHistory(page - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => fetchHistory(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      </div>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailRow)}
        title={`Claim Record — ${detailRow?.reference || ""}`}
        onClose={() => setDetailRow(null)}
      >
        {detailRow && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-xs">
              <div>
                <div className="text-slate-500">Claim Date</div>
                <div className="font-semibold">{detailRow.claim_date}</div>
              </div>
              <div>
                <div className="text-slate-500">Status</div>
                <div className="font-semibold uppercase">
                  {detailRow.status}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Component</div>
                <div className="font-semibold">
                  {detailRow.component_code} — {detailRow.component_name}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Category</div>
                <div className="font-semibold">{detailRow.category_name}</div>
              </div>
              <div>
                <div className="text-slate-500">Claim Type</div>
                <div className="font-semibold">{detailRow.claim_type}</div>
              </div>
              <div>
                <div className="text-slate-500">Quantity</div>
                <div className="font-semibold">{detailRow.quantity}</div>
              </div>
              <div>
                <div className="text-slate-500">Unit Price Snapshot</div>
                <div className="font-semibold">
                  {formatRM(detailRow.unit_price_snapshot)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Total Amount</div>
                <div className="font-bold text-navy-900">
                  {formatRM(detailRow.total_amount)}
                </div>
              </div>
            </div>
            <div className="text-xs">
              <span className="font-semibold text-slate-600">Submitted By:</span>{" "}
              {detailRow.created_by_name}
            </div>
            {detailRow.notes && (
              <div className="text-xs">
                <span className="font-semibold text-slate-600">Notes:</span>{" "}
                {detailRow.notes}
              </div>
            )}
            {detailRow.cancellation_reason && (
              <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
                <strong>Cancellation Reason:</strong>{" "}
                {detailRow.cancellation_reason}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Admin Correct / Cancel Modal */}
      <Modal
        open={Boolean(actionRow)}
        title={
          actionMode === "cancel"
            ? `Cancel Claim — ${actionRow?.reference}`
            : `Correct Claim — ${actionRow?.reference}`
        }
        onClose={() => setActionRow(null)}
      >
        <form onSubmit={submitAction} className="space-y-4">
          {actionError && (
            <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
              {actionError}
            </div>
          )}
          {actionMode === "correct" ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Claim Date"
                  type="date"
                  required
                  value={actionForm.claim_date}
                  onChange={(e) =>
                    setActionForm({ ...actionForm, claim_date: e.target.value })
                  }
                />
                <Select
                  label="Claim Type"
                  value={actionForm.claim_type}
                  onChange={(e) =>
                    setActionForm({
                      ...actionForm,
                      claim_type: e.target.value as ClaimType,
                    })
                  }
                >
                  {CLAIM_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </div>
              <Input
                label="Quantity"
                type="number"
                min="1"
                required
                value={actionForm.quantity}
                onChange={(e) =>
                  setActionForm({ ...actionForm, quantity: e.target.value })
                }
              />
              <Input
                label="Notes"
                value={actionForm.notes}
                onChange={(e) =>
                  setActionForm({ ...actionForm, notes: e.target.value })
                }
              />
            </>
          ) : (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Cancelling this claim restores {actionRow?.quantity} units back to
              the component&apos;s shared {actionRow?.claim_year} balance and
              preserves the full audit trail.
            </div>
          )}

          <Input
            label="Audit Reason (Required)"
            required
            placeholder="Explain why this record is being corrected or cancelled"
            value={actionForm.reason}
            onChange={(e) =>
              setActionForm({ ...actionForm, reason: e.target.value })
            }
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setActionRow(null)}
            >
              Close
            </Button>
            <Button
              type="submit"
              variant={actionMode === "cancel" ? "danger" : "primary"}
              disabled={saving}
            >
              {saving
                ? "Processing..."
                : actionMode === "cancel"
                ? "Confirm Cancellation"
                : "Save Correction"}
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
