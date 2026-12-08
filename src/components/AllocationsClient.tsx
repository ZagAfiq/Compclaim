"use client";

import React, { useMemo, useState } from "react";
import { Edit2, Plus, Trash2 } from "lucide-react";
import { AppShell } from "./AppShell";
import { Badge, Button, Card, Input, Modal, Select } from "./ui";
import {
  calculateYearlyClaimable,
  formatUtilization,
} from "@/lib/calculations";
import type {
  Category,
  ComponentRecord,
  UserProfile,
  YearlyAllocationRecord,
} from "@/lib/types";

export function AllocationsClient({
  user,
  initialAllocations,
  categories,
  components,
  availableYears,
  initialYear,
}: {
  user: UserProfile;
  initialAllocations: YearlyAllocationRecord[];
  categories: Category[];
  components: ComponentRecord[];
  availableYears: number[];
  initialYear: number;
}) {
  const isAdmin = user.role === "admin";
  const [allocations, setAllocations] =
    useState<YearlyAllocationRecord[]>(initialAllocations);
  const [years, setYears] = useState<number[]>(availableYears);
  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [selectedCat, setSelectedCat] = useState<string>("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<YearlyAllocationRecord | null>(null);
  const [form, setForm] = useState({
    component_id: components[0] ? String(components[0].id) : "",
    year: String(initialYear),
    yearly_quantity: "0",
    source_balance: "0",
    notes: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] =
    useState<YearlyAllocationRecord | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return allocations.filter((a) => {
      if (selectedCat !== "all" && String(a.category_id) !== selectedCat) {
        return false;
      }
      return true;
    });
  }, [allocations, selectedCat]);

  async function refreshAllocations(year: number) {
    const res = await fetch(`/api/allocations?year=${year}`);
    if (res.ok) {
      const json = await res.json();
      setAllocations(json.allocations);
      if (json.years) setYears(json.years);
    }
  }

  function openNew() {
    setEditing(null);
    setForm({
      component_id: components[0] ? String(components[0].id) : "",
      year: String(selectedYear),
      yearly_quantity: "400",
      source_balance: "0",
      notes: "",
    });
    setError(null);
    setModalOpen(true);
  }

  function openEdit(a: YearlyAllocationRecord) {
    setEditing(a);
    setForm({
      component_id: String(a.component_id),
      year: String(a.year),
      yearly_quantity: String(a.yearly_quantity),
      source_balance: String(a.source_balance),
      notes: a.notes || "",
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editing
        ? `/api/allocations/${editing.id}`
        : "/api/allocations";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          component_id: Number(form.component_id),
          year: Number(form.year),
          yearly_quantity: Number(form.yearly_quantity),
          source_balance: Number(form.source_balance),
          notes: form.notes || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save allocation");
        return;
      }
      const nextYear = Number(form.year);
      setSelectedYear(nextYear);
      await refreshAllocations(nextYear);
      setModalOpen(false);
      setFeedback(
        editing
          ? `Yearly allocation updated for ${nextYear}.`
          : `Yearly allocation created for ${nextYear}.`
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/allocations/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(json.error || "Failed to delete allocation");
        return;
      }
      const label = `${deleteTarget.component_code || ""} (${deleteTarget.year})`;
      setDeleteTarget(null);
      await refreshAllocations(selectedYear);
      setFeedback(`Deleted unused yearly allocation for ${label}.`);
    } finally {
      setDeleting(false);
    }
  }

  const previewYearlyClaimable = calculateYearlyClaimable(
    Number(form.yearly_quantity) || 0,
    Number(form.source_balance) || 0
  );

  return (
    <AppShell
      user={user}
      title="Yearly Component Allocations"
      subtitle="Shared yearly limit per component (Yearly Claimable = Yearly Quantity − Source Balance)"
      actions={
        isAdmin && (
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> Add Yearly Allocation
          </Button>
        )
      }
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
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-36">
              <Select
                label="Allocation Year"
                value={String(selectedYear)}
                onChange={(e) => {
                  const y = Number(e.target.value);
                  setSelectedYear(y);
                  refreshAllocations(y);
                }}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-60">
              <Select
                label="Category Filter"
                value={selectedCat}
                onChange={(e) => setSelectedCat(e.target.value)}
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </Card>

        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Component</th>
                  <th className="px-4 py-3 text-right">Yearly Qty</th>
                  <th className="px-4 py-3 text-right">Source Balance</th>
                  <th className="px-4 py-3 text-right">Yearly Claimable</th>
                  <th className="px-4 py-3 text-right">Pertukaran</th>
                  <th className="px-4 py-3 text-right">Dummy</th>
                  <th className="px-4 py-3 text-right">BER</th>
                  <th className="px-4 py-3 text-right">Total Claimed</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                  <th className="px-4 py-3 text-right">Utilization</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isAdmin ? 11 : 10}
                      className="px-4 py-8 text-center text-xs text-slate-500"
                    >
                      No allocations found for {selectedYear}.
                    </td>
                  </tr>
                ) : (
                  filtered.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {a.component_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {a.component_code} · {a.category_name}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {a.yearly_quantity}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={
                            a.source_balance < 0
                              ? "font-semibold text-amber-700"
                              : ""
                          }
                        >
                          {a.source_balance}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-navy-900">
                        {a.yearly_claimable}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {a.pertukaran_claimed}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {a.dummy_claimed}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {a.ber_claimed}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-sky-700">
                        {a.total_claimed}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Badge
                          tone={
                            a.remaining_claimable <= 0
                              ? "red"
                              : a.remaining_claimable <= 15
                              ? "amber"
                              : "green"
                          }
                        >
                          {a.remaining_claimable}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-medium text-slate-600">
                        {formatUtilization(a.utilization_pct)}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEdit(a)}
                              title="Edit Allocation"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(a);
                              }}
                              title="Delete Unused Allocation"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Modal
        open={modalOpen}
        title={editing ? "Update Yearly Allocation" : "Create Yearly Allocation"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}
          <Select
            label="Component"
            disabled={Boolean(editing)}
            value={form.component_id}
            onChange={(e) =>
              setForm({ ...form, component_id: e.target.value })
            }
          >
            {components.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </Select>
          <Input
            label="Allocation Year"
            type="number"
            min="2000"
            max="2100"
            disabled={Boolean(editing)}
            required
            value={form.year}
            onChange={(e) => setForm({ ...form, year: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Yearly Quantity"
              type="number"
              min="0"
              required
              value={form.yearly_quantity}
              onChange={(e) =>
                setForm({ ...form, yearly_quantity: e.target.value })
              }
            />
            <Input
              label="Source Balance (negative allowed)"
              type="number"
              required
              value={form.source_balance}
              onChange={(e) =>
                setForm({ ...form, source_balance: e.target.value })
              }
            />
          </div>
          <div className="rounded-lg border border-navy-200 bg-navy-50 px-4 py-3 text-xs text-navy-900">
            Calculated Yearly Claimable:{" "}
            <strong className="text-sm">{previewYearlyClaimable}</strong> units
            (Yearly Quantity − Source Balance)
          </div>
          <Input
            label="Notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Allocation"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title="Delete Yearly Allocation"
        onClose={() => !deleting && setDeleteTarget(null)}
      >
        {deleteTarget && (
          <div className="space-y-4 text-sm">
            {deleteError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {deleteError}
              </div>
            )}
            <p className="text-slate-700">
              Are you sure you want to permanently delete the{" "}
              <strong>{deleteTarget.year}</strong> allocation for{" "}
              <strong>
                {deleteTarget.component_code} — {deleteTarget.component_name}
              </strong>
              ?
            </p>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Deletion is permitted only when no claim records (active or
              cancelled) exist for this component in {deleteTarget.year}. This
              action will be recorded in the audit log.
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={deleting}
                onClick={confirmDelete}
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
