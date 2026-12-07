"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Coins,
  Cpu,
  Layers,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "./AppShell";
import { Badge, Button, Card, CardHeader, Select } from "./ui";
import { formatRM, formatUtilization } from "@/lib/calculations";
import type { ClaimHistoryRow, ClaimType, UserProfile, YearlyAllocationRecord } from "@/lib/types";

interface DashboardData {
  year: number;
  total_active_components: number;
  total_yearly_claimable: number;
  total_claimed_quantity: number;
  total_remaining_claimable: number;
  total_claim_amount: number;
  by_type: Record<ClaimType, { qty: number; amount: number }>;
  monthly_trend: Array<{
    month: string;
    month_num: number;
    Pertukaran: number;
    Dummy: number;
    BER: number;
    amount: number;
  }>;
  low_balance_components: YearlyAllocationRecord[];
  recent_claims: ClaimHistoryRow[];
}

export function DashboardClient({
  user,
  initialData,
  availableYears,
}: {
  user: UserProfile;
  initialData: DashboardData;
  availableYears: number[];
}) {
  const [data, setData] = useState<DashboardData>(initialData);
  const [selectedYear, setSelectedYear] = useState<number>(initialData.year);
  const [loading, setLoading] = useState(false);

  async function handleYearChange(year: number) {
    setSelectedYear(year);
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard?year=${year}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="Executive Dashboard"
      subtitle={`Yearly allocation balances, shared-limit claims, and RM summary for ${selectedYear}`}
      actions={
        <div className="flex items-center gap-2">
          <div className="w-28">
            <Select
              value={String(selectedYear)}
              onChange={(e) => handleYearChange(Number(e.target.value))}
              aria-label="Filter year"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          </div>
          <Link href="/calculator">
            <Button size="sm">
              <Calculator className="h-4 w-4" />
              New Claim
            </Button>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {/* KPI Row */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Active Components</span>
              <Cpu className="h-4 w-4 text-navy-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-navy-900">
              {data.total_active_components}
            </div>
            <div className="mt-1 text-xs text-slate-500">Master catalog items</div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Yearly Claimable</span>
              <Layers className="h-4 w-4 text-navy-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-navy-900">
              {data.total_yearly_claimable.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Qty - Source Balance ({selectedYear})
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Total Claimed</span>
              <TrendingUp className="h-4 w-4 text-sky-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-sky-700">
              {data.total_claimed_quantity.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Pertukaran + Dummy + BER
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Remaining Balance</span>
              <Layers className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-emerald-700">
              {data.total_remaining_claimable.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Shared remaining qty
            </div>
          </Card>

          <Card className="bg-navy-900 p-4 text-white">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-navy-200">
              <span>Total Claim Value</span>
              <Coins className="h-4 w-4 text-amber-300" />
            </div>
            <div className="mt-2 text-2xl font-bold text-white">
              {formatRM(data.total_claim_amount)}
            </div>
            <div className="mt-1 text-xs text-navy-200">
              {loading ? "Refreshing..." : `Active claims in ${selectedYear}`}
            </div>
          </Card>
        </div>

        {/* Claim Type Breakdown */}
        <div className="grid gap-4 md:grid-cols-3">
          {(["Pertukaran", "Dummy", "BER"] as ClaimType[]).map((type) => {
            const stat = data.by_type[type];
            return (
              <Card key={type} className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-navy-900">
                    {type} Claims
                  </span>
                  <Badge
                    tone={
                      type === "Pertukaran"
                        ? "navy"
                        : type === "Dummy"
                        ? "blue"
                        : "amber"
                    }
                  >
                    {type}
                  </Badge>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <div>
                    <div className="text-xl font-bold text-slate-900">
                      {stat.qty.toLocaleString()} units
                    </div>
                    <div className="text-xs text-slate-500">
                      Consumes shared yearly allocation
                    </div>
                  </div>
                  <div className="text-right text-sm font-semibold text-navy-700">
                    {formatRM(stat.amount)}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Chart + Low Balance Alerts */}
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title={`Monthly Claim Trend (${selectedYear})`}
              subtitle="Quantities grouped by claim type across months"
            />
            <div className="h-72 p-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthly_trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="Pertukaran" stackId="a" fill="#1b335c" />
                  <Bar dataKey="Dummy" stackId="a" fill="#0284c7" />
                  <Bar dataKey="BER" stackId="a" fill="#d97706" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Low / Exhausted Balances"
              subtitle="Components at or below remaining threshold"
            />
            <div className="divide-y divide-slate-100 p-4">
              {data.low_balance_components.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  All allocated components have healthy remaining balances.
                </p>
              ) : (
                data.low_balance_components.map((item) => (
                  <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-navy-900">
                          {item.component_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.component_code} · {item.category_name}
                        </div>
                      </div>
                      <Badge
                        tone={item.remaining_claimable <= 0 ? "red" : "amber"}
                      >
                        <AlertTriangle className="mr-1 h-3 w-3" />
                        {item.remaining_claimable} left
                      </Badge>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        Claimed {item.total_claimed} / {item.yearly_claimable}
                      </span>
                      <span>{formatUtilization(item.utilization_pct)} used</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Recent Claim Activity */}
        <Card>
          <CardHeader
            title="Recent Claim Activity"
            subtitle={`Latest submitted claims in ${selectedYear}`}
            action={
              <Link
                href="/history"
                className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:text-navy-900"
              >
                View all history
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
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
                  <th className="px-4 py-3 text-right">Amount (RM)</th>
                  <th className="px-4 py-3">Submitted By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_claims.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center text-xs text-slate-500"
                    >
                      No claim activity recorded for {selectedYear}.
                    </td>
                  </tr>
                ) : (
                  data.recent_claims.map((row) => (
                    <tr key={row.item_id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-navy-800">
                        {row.reference}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {row.claim_date}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="text-xs font-medium text-slate-900">
                          {row.component_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.component_code}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          tone={
                            row.claim_type === "Pertukaran"
                              ? "navy"
                              : row.claim_type === "Dummy"
                              ? "blue"
                              : "amber"
                          }
                        >
                          {row.claim_type}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium">
                        {row.quantity}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-navy-900">
                        {formatRM(row.total_amount)}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {row.created_by_name}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
