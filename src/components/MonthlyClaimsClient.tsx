"use client";

import React, { useState } from "react";
import { AppShell } from "./AppShell";
import { Card, Select } from "./ui";
import { formatRM } from "@/lib/calculations";
import type { MonthlyComponentSummary, UserProfile } from "@/lib/types";

const MONTHS = [
  { value: "all", label: "All Months (Full Year)" },
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

export function MonthlyClaimsClient({
  user,
  initialSummary,
  availableYears,
  initialYear,
}: {
  user: UserProfile;
  initialSummary: MonthlyComponentSummary[];
  availableYears: number[];
  initialYear: number;
}) {
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState("all");
  const [rows, setRows] = useState<MonthlyComponentSummary[]>(initialSummary);
  const [loading, setLoading] = useState(false);

  async function loadSummary(nextYear: number, nextMonth: string) {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/claims/monthly?year=${nextYear}&month=${nextMonth}`
      );
      if (res.ok) {
        const json = await res.json();
        setRows(json.summary);
      }
    } finally {
      setLoading(false);
    }
  }

  const totals = rows.reduce(
    (acc, r) => ({
      pertukaran: acc.pertukaran + r.pertukaran_qty,
      dummy: acc.dummy + r.dummy_qty,
      ber: acc.ber + r.ber_qty,
      totalQty: acc.totalQty + r.total_qty,
      totalAmount: acc.totalAmount + r.total_amount,
    }),
    { pertukaran: 0, dummy: 0, ber: 0, totalQty: 0, totalAmount: 0 }
  );

  return (
    <AppShell
      user={user}
      title="Monthly Claim Summary"
      subtitle="Claims grouped by component with separate Pertukaran, Dummy, and BER quantities and RM totals"
    >
      <div className="space-y-4">
        <Card className="p-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-36">
              <Select
                label="Year"
                value={String(year)}
                onChange={(e) => {
                  const y = Number(e.target.value);
                  setYear(y);
                  loadSummary(y, month);
                }}
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-56">
              <Select
                label="Month"
                value={month}
                onChange={(e) => {
                  const m = e.target.value;
                  setMonth(m);
                  loadSummary(year, m);
                }}
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </div>
            {loading && (
              <span className="pb-2 text-xs text-slate-500">Loading...</span>
            )}
          </div>
        </Card>

        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Component</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Pertukaran</th>
                  <th className="px-4 py-3 text-right">Dummy</th>
                  <th className="px-4 py-3 text-right">BER</th>
                  <th className="px-4 py-3 text-right">Total Qty</th>
                  <th className="px-4 py-3 text-right">Total Amount (RM)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center text-xs text-slate-500"
                    >
                      No active claims for the selected period.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.component_id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {r.component_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {r.component_code}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {r.category_name}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {r.pertukaran_qty}
                      </td>
                      <td className="px-4 py-3 text-right">{r.dummy_qty}</td>
                      <td className="px-4 py-3 text-right">{r.ber_qty}</td>
                      <td className="px-4 py-3 text-right font-semibold text-navy-900">
                        {r.total_qty}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-navy-900">
                        {formatRM(r.total_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {rows.length > 0 && (
                <tfoot className="border-t-2 border-slate-200 bg-navy-50/70 font-semibold text-navy-900">
                  <tr>
                    <td colSpan={2} className="px-4 py-3">
                      Period Totals
                    </td>
                    <td className="px-4 py-3 text-right">{totals.pertukaran}</td>
                    <td className="px-4 py-3 text-right">{totals.dummy}</td>
                    <td className="px-4 py-3 text-right">{totals.ber}</td>
                    <td className="px-4 py-3 text-right">{totals.totalQty}</td>
                    <td className="px-4 py-3 text-right">
                      {formatRM(totals.totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
