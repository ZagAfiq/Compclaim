"use client";

import React, { useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { AppShell } from "./AppShell";
import { Button, Card, CardHeader, Select } from "./ui";
import { formatRM, formatUtilization } from "@/lib/calculations";
import type {
  ClaimHistoryRow,
  MonthlyComponentSummary,
  UserProfile,
  YearlyAllocationRecord,
} from "@/lib/types";

type ReportTab = "allocation" | "claims_by_component" | "historical_activity";

export function ReportsClient({
  user,
  availableYears,
  initialYear,
  initialAllocations,
  initialMonthly,
  initialHistory,
}: {
  user: UserProfile;
  availableYears: number[];
  initialYear: number;
  initialAllocations: YearlyAllocationRecord[];
  initialMonthly: MonthlyComponentSummary[];
  initialHistory: ClaimHistoryRow[];
}) {
  const [year, setYear] = useState(initialYear);
  const [tab, setTab] = useState<ReportTab>("allocation");
  const [allocations, setAllocations] = useState(initialAllocations);
  const [monthly, setMonthly] = useState(initialMonthly);
  const [history, setHistory] = useState(initialHistory);
  const [loading, setLoading] = useState(false);

  async function handleYearChange(nextYear: number) {
    setYear(nextYear);
    setLoading(true);
    try {
      const [aRes, mRes, hRes] = await Promise.all([
        fetch(`/api/allocations?year=${nextYear}`),
        fetch(`/api/claims/monthly?year=${nextYear}&month=all`),
        fetch(`/api/claims?year=${nextYear}&page=1&pageSize=200`),
      ]);
      if (aRes.ok) setAllocations((await aRes.json()).allocations);
      if (mRes.ok) setMonthly((await mRes.json()).summary);
      if (hRes.ok) setHistory((await hRes.json()).rows);
    } finally {
      setLoading(false);
    }
  }

  function exportExcel() {
    const wb = XLSX.utils.book_new();

    const allocSheetData = allocations.map((a) => ({
      Year: a.year,
      Code: a.component_code,
      Component: a.component_name,
      Category: a.category_name,
      "Yearly Quantity": a.yearly_quantity,
      "Source Balance": a.source_balance,
      "Yearly Claimable": a.yearly_claimable,
      Pertukaran: a.pertukaran_claimed,
      Dummy: a.dummy_claimed,
      BER: a.ber_claimed,
      "Total Claimed": a.total_claimed,
      "Remaining Claimable": a.remaining_claimable,
      "Utilization (%)": formatUtilization(a.utilization_pct),
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(allocSheetData),
      "Yearly Allocations"
    );

    const compSheetData = monthly.map((m) => ({
      Code: m.component_code,
      Component: m.component_name,
      Category: m.category_name,
      Pertukaran: m.pertukaran_qty,
      Dummy: m.dummy_qty,
      BER: m.ber_qty,
      "Total Qty": m.total_qty,
      "Total Amount (RM)": m.total_amount,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(compSheetData),
      "Claims by Component"
    );

    const histSheetData = history.map((h) => ({
      Reference: h.reference,
      Date: h.claim_date,
      Code: h.component_code,
      Component: h.component_name,
      Category: h.category_name,
      Type: h.claim_type,
      Quantity: h.quantity,
      "Unit Price (RM)": h.unit_price_snapshot,
      "Total Amount (RM)": h.total_amount,
      Status: h.status,
      "Submitted By": h.created_by_name,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(histSheetData),
      "Claim History"
    );

    XLSX.writeFile(wb, `COMPCLAIM_Report_${year}.xlsx`);
  }

  function exportPDF() {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text(`COMPCLAIM Enterprise Report — Year ${year}`, 14, 15);
    doc.setFontSize(9);
    doc.text(
      `Generated on ${new Date().toISOString().slice(0, 10)} by ${user.full_name}`,
      14,
      21
    );

    if (tab === "allocation") {
      autoTable(doc, {
        startY: 26,
        head: [
          [
            "Code",
            "Component",
            "Yearly Qty",
            "Source Bal",
            "Claimable",
            "Pertukaran",
            "Dummy",
            "BER",
            "Claimed",
            "Remaining",
            "Util %",
          ],
        ],
        body: allocations.map((a) => [
          a.component_code || "",
          a.component_name || "",
          a.yearly_quantity,
          a.source_balance,
          a.yearly_claimable,
          a.pertukaran_claimed,
          a.dummy_claimed,
          a.ber_claimed,
          a.total_claimed,
          a.remaining_claimable,
          formatUtilization(a.utilization_pct),
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [27, 51, 92] },
      });
    } else if (tab === "claims_by_component") {
      autoTable(doc, {
        startY: 26,
        head: [
          [
            "Code",
            "Component",
            "Category",
            "Pertukaran",
            "Dummy",
            "BER",
            "Total Qty",
            "Amount (RM)",
          ],
        ],
        body: monthly.map((m) => [
          m.component_code,
          m.component_name,
          m.category_name,
          m.pertukaran_qty,
          m.dummy_qty,
          m.ber_qty,
          m.total_qty,
          formatRM(m.total_amount),
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [27, 51, 92] },
      });
    } else {
      autoTable(doc, {
        startY: 26,
        head: [
          [
            "Reference",
            "Date",
            "Component",
            "Type",
            "Qty",
            "Unit Price",
            "Amount",
            "Status",
            "Submitted By",
          ],
        ],
        body: history.map((h) => [
          h.reference,
          h.claim_date,
          h.component_name,
          h.claim_type,
          h.quantity,
          formatRM(h.unit_price_snapshot),
          formatRM(h.total_amount),
          h.status,
          h.created_by_name,
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [27, 51, 92] },
      });
    }

    doc.save(`COMPCLAIM_${tab}_${year}.pdf`);
  }

  return (
    <AppShell
      user={user}
      title="Reports & Export"
      subtitle="Yearly allocation utilization, claims by type & component, RM totals, and Excel / PDF export"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-28">
            <Select
              value={String(year)}
              onChange={(e) => handleYearChange(Number(e.target.value))}
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          </div>
          <Button size="sm" variant="outline" onClick={exportExcel}>
            <FileSpreadsheet className="h-4 w-4" /> Export Excel
          </Button>
          <Button size="sm" onClick={exportPDF}>
            <Download className="h-4 w-4" /> Export PDF
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <button
            onClick={() => setTab("allocation")}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              tab === "allocation"
                ? "bg-navy-800 text-white"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            Yearly & Remaining Allocation
          </button>
          <button
            onClick={() => setTab("claims_by_component")}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              tab === "claims_by_component"
                ? "bg-navy-800 text-white"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            Claims by Type & Component (RM)
          </button>
          <button
            onClick={() => setTab("historical_activity")}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              tab === "historical_activity"
                ? "bg-navy-800 text-white"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            Historical Activity
          </button>
          {loading && (
            <span className="self-center text-xs text-slate-500">
              Updating...
            </span>
          )}
        </div>

        {tab === "allocation" && (
          <Card>
            <CardHeader
              title={`Yearly Component Allocation & Remaining Balance (${year})`}
              subtitle="Combined Pertukaran, Dummy, and BER consumption against shared yearly claimable limits"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Component</th>
                    <th className="px-4 py-3 text-right">Yearly Qty</th>
                    <th className="px-4 py-3 text-right">Source Bal</th>
                    <th className="px-4 py-3 text-right">Claimable</th>
                    <th className="px-4 py-3 text-right">Pertukaran</th>
                    <th className="px-4 py-3 text-right">Dummy</th>
                    <th className="px-4 py-3 text-right">BER</th>
                    <th className="px-4 py-3 text-right">Total Claimed</th>
                    <th className="px-4 py-3 text-right">Remaining</th>
                    <th className="px-4 py-3 text-right">Utilization</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allocations.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{a.component_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {a.component_code}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right">{a.yearly_quantity}</td>
                      <td className="px-4 py-2.5 text-right">{a.source_balance}</td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {a.yearly_claimable}
                      </td>
                      <td className="px-4 py-2.5 text-right">{a.pertukaran_claimed}</td>
                      <td className="px-4 py-2.5 text-right">{a.dummy_claimed}</td>
                      <td className="px-4 py-2.5 text-right">{a.ber_claimed}</td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {a.total_claimed}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-navy-900">
                        {a.remaining_claimable}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {formatUtilization(a.utilization_pct)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === "claims_by_component" && (
          <Card>
            <CardHeader
              title={`Claims by Component & Type (${year})`}
              subtitle="Quantities and total claim amounts in Malaysian Ringgit (RM)"
            />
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
                    <th className="px-4 py-3 text-right">Amount (RM)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthly.map((m) => (
                    <tr key={m.component_id}>
                      <td className="px-4 py-2.5 font-medium">
                        {m.component_code} — {m.component_name}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {m.category_name}
                      </td>
                      <td className="px-4 py-2.5 text-right">{m.pertukaran_qty}</td>
                      <td className="px-4 py-2.5 text-right">{m.dummy_qty}</td>
                      <td className="px-4 py-2.5 text-right">{m.ber_qty}</td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {m.total_qty}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-navy-900">
                        {formatRM(m.total_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === "historical_activity" && (
          <Card>
            <CardHeader
              title={`Historical Claim Activity (${year})`}
              subtitle="Line-level claim items with historical unit price snapshots"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Component</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">Unit Price</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Creator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((h) => (
                    <tr key={h.item_id}>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold">
                        {h.reference}
                      </td>
                      <td className="px-4 py-2.5 text-xs">{h.claim_date}</td>
                      <td className="px-4 py-2.5 text-xs">{h.component_name}</td>
                      <td className="px-4 py-2.5 text-xs">{h.claim_type}</td>
                      <td className="px-4 py-2.5 text-right">{h.quantity}</td>
                      <td className="px-4 py-2.5 text-right">
                        {formatRM(h.unit_price_snapshot)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {formatRM(h.total_amount)}
                      </td>
                      <td className="px-4 py-2.5 text-xs">{h.status}</td>
                      <td className="px-4 py-2.5 text-xs">{h.created_by_name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
