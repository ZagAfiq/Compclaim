"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  Trash2,
  XCircle,
} from "lucide-react";
import * as XLSX from "xlsx";
import { AppShell } from "./AppShell";
import { Badge, Button, Card, CardHeader, Select } from "./ui";
import type {
  ComponentRecord,
  ImportBatchRecord,
  UserProfile,
} from "@/lib/types";

type ImportType = "yearly_allocation" | "historical_claims";

interface EvaluatedRow {
  rowNumber: number;
  componentRef?: string;
  componentId?: number;
  year?: string | number;
  yearlyQuantity?: string | number;
  sourceBalance?: string | number;
  claimDate?: string;
  claimType?: string;
  quantity?: string | number;
  unitPrice?: string | number;
  notes?: string;
  resolvedComponentId: number | null;
  resolvedComponentLabel: string | null;
  status: "valid" | "duplicate" | "error";
  errors: string[];
  warnings: string[];
}

export function ImportClient({
  user,
  components,
  initialBatches,
}: {
  user: UserProfile;
  components: ComponentRecord[];
  initialBatches: ImportBatchRecord[];
}) {
  const [importType, setImportType] = useState<ImportType>("yearly_allocation");
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRecords, setRawRecords] = useState<Record<string, unknown>[]>([]);
  const [ambiguousColumnWarning, setAmbiguousColumnWarning] = useState(false);

  // Field mapping state
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [evaluatedRows, setEvaluatedRows] = useState<EvaluatedRow[] | null>(null);
  const [batches, setBatches] = useState<ImportBatchRecord[]>(initialBatches);
  const [commitResult, setCommitResult] = useState<{
    status: string;
    totalRows: number;
    savedRows: number;
    skippedRows: number;
  } | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  function autoMapHeaders(cols: string[], type: ImportType) {
    const find = (patterns: string[]) =>
      cols.find((c) =>
        patterns.some((p) => c.toLowerCase().includes(p.toLowerCase()))
      ) || "";

    if (type === "yearly_allocation") {
      setMapping({
        componentRef: find(["component", "code", "part"]),
        year: find(["year", "tahun"]),
        yearlyQuantity: find(["yearly quantity", "yearly_quantity", "qty", "quantity"]),
        sourceBalance: find(["source balance", "source_balance", "balance"]),
        notes: find(["notes", "remark"]),
      });
    } else {
      setMapping({
        componentRef: find(["component", "code", "part"]),
        claimDate: find(["date", "claim_date", "tarikh"]),
        claimType: find(["type", "claim_type", "jenis"]),
        quantity: find(["quantity", "qty", "kuantiti"]),
        unitPrice: find(["price", "unit_price", "harga"]),
        notes: find(["notes", "remark"]),
      });
    }
  }

  function downloadTemplate(type: ImportType) {
    const wb = XLSX.utils.book_new();
    if (type === "yearly_allocation") {
      const sample = [
        {
          Component: "PC-SSD-512",
          Year: 2027,
          "Yearly Quantity": 400,
          "Source Balance": 150,
          Notes: "2027 baseline allocation",
        },
      ];
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(sample),
        "Allocations"
      );
      XLSX.writeFile(wb, "COMPCLAIM_Allocation_Template.xlsx");
    } else {
      const sample = [
        {
          Component: "PC-SSD-512",
          "Claim Date": "2026-11-25",
          "Claim Type": "Pertukaran",
          Quantity: 4,
          "Unit Price": 245.0,
          Notes: "Historical monthly batch",
        },
      ];
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(sample),
        "Claims"
      );
      XLSX.writeFile(wb, "COMPCLAIM_Claims_Template.xlsx");
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtractError(null);
    setEvaluatedRows(null);
    setCommitResult(null);
    setFileName(file.name);

    try {
      if (file.name.toLowerCase().endsWith(".pdf")) {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;

        const lines: string[] = [];
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();
          const rowMap = new Map<number, Array<{ x: number; text: string }>>();
          for (const item of content.items) {
            if ("str" in item && item.str.trim()) {
              const y = Math.round(item.transform[5] / 4) * 4;
              const x = item.transform[4];
              const arr = rowMap.get(y) || [];
              arr.push({ x, text: item.str.trim() });
              rowMap.set(y, arr);
            }
          }
          const sortedYs = Array.from(rowMap.keys()).sort((a, b) => b - a);
          for (const y of sortedYs) {
            const cells = rowMap
              .get(y)!
              .sort((a, b) => a.x - b.x)
              .map((c) => c.text);
            lines.push(cells.join(" | "));
          }
        }

        if (lines.length < 2) {
          setExtractError(
            "No extractable table text found in PDF. Scanned/image-based PDFs require OCR or manual entry in Excel before import."
          );
          return;
        }

        const parsedRows = lines.slice(1).map((line) => {
          const parts = line.split("|").map((s) => s.trim());
          return {
            Col1: parts[0] || "",
            Col2: parts[1] || "",
            Col3: parts[2] || "",
            Col4: parts[3] || "",
            Col5: parts[4] || "",
          };
        });
        const cols = ["Col1", "Col2", "Col3", "Col4", "Col5"];
        setHeaders(cols);
        setRawRecords(parsedRows);
        setAmbiguousColumnWarning(
          lines[0].toLowerCase().includes("total claimable by month")
        );
        autoMapHeaders(cols, importType);
      } else {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: "array", cellDates: false });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(
          firstSheet,
          { defval: "", raw: false }
        );
        if (json.length === 0) {
          setExtractError("The uploaded spreadsheet has no data rows.");
          return;
        }
        const cols = Object.keys(json[0]);
        setHeaders(cols);
        setRawRecords(json);
        setAmbiguousColumnWarning(
          cols.some((c) => c.toLowerCase().includes("total claimable by month"))
        );
        autoMapHeaders(cols, importType);
      }
    } catch (err) {
      setExtractError(
        err instanceof Error
          ? `Failed to read file: ${err.message}`
          : "Unreadable import file."
      );
    }
  }

  function buildMappedPayload() {
    return rawRecords.map((rec, idx) => ({
      rowNumber: idx + 1,
      componentRef: mapping.componentRef ? String(rec[mapping.componentRef] ?? "") : "",
      year: mapping.year ? String(rec[mapping.year] ?? "") : undefined,
      yearlyQuantity: mapping.yearlyQuantity
        ? String(rec[mapping.yearlyQuantity] ?? "")
        : undefined,
      sourceBalance: mapping.sourceBalance
        ? String(rec[mapping.sourceBalance] ?? "0")
        : "0",
      claimDate: mapping.claimDate ? String(rec[mapping.claimDate] ?? "") : undefined,
      claimType: mapping.claimType ? String(rec[mapping.claimType] ?? "") : undefined,
      quantity: mapping.quantity ? String(rec[mapping.quantity] ?? "") : undefined,
      unitPrice: mapping.unitPrice ? String(rec[mapping.unitPrice] ?? "") : undefined,
      notes: mapping.notes ? String(rec[mapping.notes] ?? "") : undefined,
    }));
  }

  async function runValidation(overrideRows?: EvaluatedRow[]) {
    setBusy(true);
    try {
      const rowsToSend = overrideRows ?? buildMappedPayload();
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "validate",
          importType,
          fileName: fileName || "upload.xlsx",
          rows: rowsToSend,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setEvaluatedRows(json.rows);
      }
    } finally {
      setBusy(false);
    }
  }

  async function confirmCommit() {
    if (!evaluatedRows) return;
    setBusy(true);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "commit",
          importType,
          fileName: fileName || "upload.xlsx",
          rows: evaluatedRows,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setCommitResult(json);
        const batchRes = await fetch("/api/import");
        if (batchRes.ok) {
          setBatches((await batchRes.json()).batches);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  function removePreviewRow(rowNumber: number) {
    if (!evaluatedRows) return;
    setEvaluatedRows(evaluatedRows.filter((r) => r.rowNumber !== rowNumber));
    setFeedback(`Removed staged row #${rowNumber} from preview.`);
  }

  function clearStagedPreview() {
    setFileName("");
    setHeaders([]);
    setRawRecords([]);
    setMapping({});
    setEvaluatedRows(null);
    setAmbiguousColumnWarning(false);
    setExtractError(null);
    setCommitResult(null);
    setClearModalOpen(false);
    setFeedback(
      "Cleared uncommitted import preview and staged file. Committed import batches remain intact."
    );
  }

  function updateRowComponentMapping(rowNumber: number, compId: number) {
    if (!evaluatedRows) return;
    const updated = evaluatedRows.map((r) =>
      r.rowNumber === rowNumber ? { ...r, componentId: compId } : r
    );
    runValidation(updated);
  }

  return (
    <AppShell
      user={user}
      title="Data Import Wizard (Excel & PDF)"
      subtitle="Upload, map fields, validate duplicates/formula errors, preview, and confirm before saving"
      actions={
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => downloadTemplate("yearly_allocation")}
          >
            <Download className="h-3.5 w-3.5" /> Allocation Template
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => downloadTemplate("historical_claims")}
          >
            <Download className="h-3.5 w-3.5" /> Claims Template
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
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
        <Card className="p-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Select
              label="1. Select Import Type"
              value={importType}
              onChange={(e) => {
                const t = e.target.value as ImportType;
                setImportType(t);
                setEvaluatedRows(null);
                if (headers.length > 0) autoMapHeaders(headers, t);
              }}
            >
              <option value="yearly_allocation">
                Yearly Component Allocations
              </option>
              <option value="historical_claims">
                Historical Monthly Claims
              </option>
            </Select>

            <div className="space-y-1">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                2. Upload Excel (.xlsx / .csv) or PDF
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-navy-300 bg-navy-50/40 px-4 py-2 text-sm font-medium text-navy-800 hover:bg-navy-50">
                <FileUp className="h-4 w-4" />
                <span>{fileName || "Choose spreadsheet or PDF file..."}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {extractError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {extractError}
            </div>
          )}

          {ambiguousColumnWarning && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <strong>Column Verification Required (Section 14):</strong> The
                source file contains a column labelled &ldquo;Total Claimable by
                month&rdquo;. Verify its meaning against the source layout before
                mapping it to quantity or RM amount.
              </div>
            </div>
          )}

          {headers.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-600">
                3. Map Extracted Columns ({rawRecords.length} rows detected)
              </h3>
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {Object.keys(mapping).map((field) => (
                  <Select
                    key={field}
                    label={field}
                    value={mapping[field] || ""}
                    onChange={(e) =>
                      setMapping({ ...mapping, [field]: e.target.value })
                    }
                  >
                    <option value="">-- Unmapped --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </Select>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setClearModalOpen(true)}
                  disabled={busy}
                >
                  Clear Staging
                </Button>
                <Button onClick={() => runValidation()} disabled={busy}>
                  {busy ? "Validating..." : "Validate & Preview Rows"}
                </Button>
              </div>
            </div>
          )}
        </Card>

        {evaluatedRows && (
          <Card>
            <CardHeader
              title="4. Validation Preview & Confirmation"
              subtitle={`Valid: ${
                evaluatedRows.filter((r) => r.status === "valid").length
              } · Duplicates/Warnings: ${
                evaluatedRows.filter((r) => r.status === "duplicate").length
              } · Errors: ${
                evaluatedRows.filter((r) => r.status === "error").length
              }`}
              action={
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setClearModalOpen(true)}
                    disabled={busy}
                  >
                    Clear Preview
                  </Button>
                  <Button
                    onClick={confirmCommit}
                    disabled={
                      busy ||
                      evaluatedRows.filter((r) => r.status === "valid").length === 0
                    }
                  >
                    Confirm & Save Valid Rows
                  </Button>
                </div>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Row</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Component Mapping</th>
                    <th className="px-3 py-2.5">Data</th>
                    <th className="px-3 py-2.5">Validation Messages</th>
                    <th className="px-3 py-2.5 text-right">Exclude</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {evaluatedRows.map((r) => (
                    <tr key={r.rowNumber} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono">#{r.rowNumber}</td>
                      <td className="px-3 py-2.5">
                        {r.status === "valid" && (
                          <Badge tone="green">
                            <CheckCircle2 className="mr-1 h-3 w-3" /> Valid
                          </Badge>
                        )}
                        {r.status === "duplicate" && (
                          <Badge tone="amber">
                            <AlertTriangle className="mr-1 h-3 w-3" /> Duplicate
                          </Badge>
                        )}
                        {r.status === "error" && (
                          <Badge tone="red">
                            <XCircle className="mr-1 h-3 w-3" /> Error
                          </Badge>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={r.resolvedComponentId ?? ""}
                          onChange={(e) =>
                            updateRowComponentMapping(
                              r.rowNumber,
                              Number(e.target.value)
                            )
                          }
                          className="rounded border border-slate-300 px-2 py-1 text-xs"
                        >
                          <option value="">
                            {r.componentRef || "Select component..."}
                          </option>
                          {components.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.code} — {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {importType === "yearly_allocation"
                          ? `Year ${r.year ?? "?"} · Qty ${r.yearlyQuantity ?? "?"} · Bal ${r.sourceBalance ?? 0}`
                          : `${r.claimDate ?? "?"} · ${r.claimType ?? "?"} · Qty ${r.quantity ?? "?"}`}
                      </td>
                      <td className="px-3 py-2.5">
                        {r.errors.map((e, i) => (
                          <div key={i} className="text-red-600">
                            {e}
                          </div>
                        ))}
                        {r.warnings.map((w, i) => (
                          <div key={i} className="text-amber-700">
                            {w}
                          </div>
                        ))}
                        {r.errors.length === 0 && r.warnings.length === 0 && (
                          <span className="text-emerald-700">Ready to save</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          onClick={() => removePreviewRow(r.rowNumber)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Exclude row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {commitResult && (
          <Card className="border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
            <strong>Import Completed ({commitResult.status}):</strong> Saved{" "}
            {commitResult.savedRows} of {commitResult.totalRows} rows (
            {commitResult.skippedRows} skipped).
          </Card>
        )}

        <Card>
          <CardHeader
            title="Recent Import Batches"
            subtitle="Audit history of confirmed spreadsheet and PDF imports"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">File Name</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Saved</th>
                  <th className="px-4 py-3 text-right">Skipped</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Uploaded By</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-6 text-center text-xs text-slate-500"
                    >
                      No import batches recorded yet.
                    </td>
                  </tr>
                ) : (
                  batches.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-2.5 font-medium">{b.file_name}</td>
                      <td className="px-4 py-2.5 text-xs">{b.import_type}</td>
                      <td className="px-4 py-2.5 text-right">{b.total_rows}</td>
                      <td className="px-4 py-2.5 text-right text-emerald-700 font-semibold">
                        {b.valid_rows}
                      </td>
                      <td className="px-4 py-2.5 text-right text-amber-700">
                        {b.skipped_rows}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          tone={
                            b.status === "completed"
                              ? "green"
                              : b.status === "partial"
                              ? "amber"
                              : "red"
                          }
                        >
                          {b.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-xs">{b.uploaded_by_name}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        {b.created_at}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {clearModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-navy-900">
              Clear Uncommitted Import Preview
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              This removes all staged rows and uploaded file mappings from the
              preview. Previously committed import batches and claims will not
              be affected.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setClearModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={clearStagedPreview}
              >
                Confirm Clear
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
