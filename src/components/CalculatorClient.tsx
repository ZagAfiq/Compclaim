"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, AlertCircle, Send } from "lucide-react";
import { AppShell } from "./AppShell";
import { Badge, Button, Card, CardHeader, Input, Select } from "./ui";
import {
  calculateClaimAmount,
  extractClaimYear,
  formatRM,
  validateClaimRequest,
} from "@/lib/calculations";
import {
  CLAIM_TYPES,
  type Category,
  type ClaimType,
  type ComponentRecord,
  type UserProfile,
  type YearlyAllocationRecord,
} from "@/lib/types";

export function CalculatorClient({
  user,
  categories,
  components,
  initialAllocations,
}: {
  user: UserProfile;
  categories: Category[];
  components: ComponentRecord[];
  initialAllocations: YearlyAllocationRecord[];
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [allocations, setAllocations] =
    useState<YearlyAllocationRecord[]>(initialAllocations);

  const [claimDate, setClaimDate] = useState(today);
  const [categoryId, setCategoryId] = useState<string>("all");
  const [componentId, setComponentId] = useState<string>(
    components[0] ? String(components[0].id) : ""
  );
  const [claimType, setClaimType] = useState<ClaimType>("Pertukaran");
  const [quantity, setQuantity] = useState<string>("1");
  const [notes, setNotes] = useState<string>("");

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    reference: string;
    remaining_after: number;
    total_amount: number;
  } | null>(null);

  const filteredComponents = useMemo(() => {
    if (categoryId === "all") return components;
    return components.filter((c) => String(c.category_id) === categoryId);
  }, [components, categoryId]);

  const selectedComponent = useMemo(
    () => components.find((c) => String(c.id) === componentId) ?? null,
    [components, componentId]
  );

  let parsedYear: number | null = null;
  try {
    parsedYear = extractClaimYear(claimDate);
  } catch {
    parsedYear = null;
  }

  const activeAllocation = useMemo(() => {
    if (!selectedComponent || parsedYear === null) return null;
    return (
      allocations.find(
        (a) => a.component_id === selectedComponent.id && a.year === parsedYear
      ) ?? null
    );
  }, [allocations, selectedComponent, parsedYear]);

  const qtyNum = Number(quantity);
  const unitPrice = selectedComponent?.default_unit_price ?? 0;
  const calculatedAmount =
    Number.isFinite(qtyNum) && qtyNum > 0
      ? calculateClaimAmount(qtyNum, unitPrice)
      : 0;

  const previewValidation = validateClaimRequest({
    quantity: Number.isInteger(qtyNum) ? qtyNum : 0,
    remainingClaimable: activeAllocation
      ? activeAllocation.remaining_claimable
      : null,
    componentActive: selectedComponent?.status === "active",
    claimType,
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    setSuccessInfo(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          claim_date: claimDate,
          component_id: Number(componentId),
          claim_type: claimType,
          quantity: Number(quantity),
          notes: notes || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setServerError(json.error || "Claim submission rejected");
        return;
      }

      setSuccessInfo({
        reference: json.claim.reference,
        remaining_after: json.remaining_after,
        total_amount: json.claim.items[0]?.total_amount ?? calculatedAmount,
      });
      setQuantity("1");
      setNotes("");

      const allocRes = await fetch("/api/allocations");
      if (allocRes.ok) {
        const allocJson = await allocRes.json();
        setAllocations(allocJson.allocations);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="Claim Calculator & Direct Submission"
      subtitle="Preview shared yearly balance, calculate RM amount, and submit claims directly (no approval queue required)"
    >
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Claim Details"
            subtitle="Server re-validates the authoritative remaining balance atomically on submit"
          />
          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            {serverError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{serverError}</span>
              </div>
            )}
            {successInfo && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <div className="font-semibold">
                    Claim {successInfo.reference} recorded successfully!
                  </div>
                  <div>
                    Claim Amount: {formatRM(successInfo.total_amount)} ·
                    Remaining Shared Balance: {successInfo.remaining_after} units
                  </div>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Claim Date"
                type="date"
                required
                value={claimDate}
                onChange={(e) => setClaimDate(e.target.value)}
              />
              <Select
                label="Claim Type"
                value={claimType}
                onChange={(e) => setClaimType(e.target.value as ClaimType)}
              >
                {CLAIM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Filter by Category"
                value={categoryId}
                onChange={(e) => {
                  const val = e.target.value;
                  setCategoryId(val);
                  const nextList =
                    val === "all"
                      ? components
                      : components.filter((c) => String(c.category_id) === val);
                  if (nextList[0]) {
                    setComponentId(String(nextList[0].id));
                  }
                }}
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>

              <Select
                label="Component"
                value={componentId}
                onChange={(e) => setComponentId(e.target.value)}
              >
                {filteredComponents.map((comp) => (
                  <option key={comp.id} value={comp.id}>
                    {comp.code} — {comp.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Requested Quantity"
                type="number"
                min="1"
                step="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
              <Input
                label="Applicable Unit Price (RM)"
                value={formatRM(unitPrice)}
                disabled
              />
            </div>

            <Input
              label="Notes / Reference Remarks (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ticket reference, location, or reason"
            />

            {!previewValidation.valid && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                Preview warning: {previewValidation.error}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="submit"
                disabled={submitting || !selectedComponent}
              >
                <Send className="h-4 w-4" />
                {submitting ? "Submitting Claim..." : "Submit Claim"}
              </Button>
            </div>
          </form>
        </Card>

        {/* Live Calculation Summary Card */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Live Allocation & RM Preview"
            subtitle={
              parsedYear
                ? `Shared yearly pool for ${parsedYear}`
                : "Select a valid claim date"
            }
          />
          <div className="space-y-4 p-5 text-sm">
            {activeAllocation ? (
              <>
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Yearly Quantity</span>
                    <span className="font-semibold text-slate-900">
                      {activeAllocation.yearly_quantity}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Source Balance</span>
                    <span className="font-semibold text-slate-900">
                      {activeAllocation.source_balance}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-xs font-semibold text-navy-900">
                    <span>Yearly Claimable</span>
                    <span>{activeAllocation.yearly_claimable}</span>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border border-slate-200 p-4 text-xs">
                  <div className="mb-2 font-semibold uppercase tracking-wide text-slate-500">
                    Shared Pool Breakdown ({parsedYear})
                  </div>
                  <div className="flex justify-between">
                    <span>Pertukaran</span>
                    <span>{activeAllocation.pertukaran_claimed}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Dummy</span>
                    <span>{activeAllocation.dummy_claimed}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>BER</span>
                    <span>{activeAllocation.ber_claimed}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold">
                    <span>Total Claimed</span>
                    <span>{activeAllocation.total_claimed}</span>
                  </div>
                  <div className="flex justify-between pt-1 text-sm font-bold text-navy-900">
                    <span>Remaining Available</span>
                    <Badge
                      tone={
                        activeAllocation.remaining_claimable <= 0
                          ? "red"
                          : "green"
                      }
                    >
                      {activeAllocation.remaining_claimable} units
                    </Badge>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-700">
                No yearly allocation exists for this component in{" "}
                {parsedYear ?? "the selected year"}. Ask Admin to add an
                allocation before claiming.
              </div>
            )}

            <div className="rounded-xl bg-navy-900 p-4 text-white">
              <div className="text-xs uppercase tracking-wide text-navy-200">
                Calculated Claim Amount
              </div>
              <div className="mt-1 text-2xl font-bold">
                {formatRM(calculatedAmount)}
              </div>
              <div className="mt-1 text-xs text-navy-200">
                {Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 0} ×{" "}
                {formatRM(unitPrice)} ({claimType})
              </div>
            </div>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
