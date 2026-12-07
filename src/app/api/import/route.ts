import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  findDuplicateClaimReference,
  getAllocationForComponentYear,
  insertImportedAllocationAndAudit,
  listComponents,
  listImportBatches,
  recordImportBatch,
  submitClaimAtomic,
} from "@/lib/db";
import { handleApiError } from "@/lib/api-utils";
import { extractClaimYear } from "@/lib/calculations";
import type { ClaimType } from "@/lib/types";

interface RawImportRow {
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
}

const EXCEL_ERROR_TOKENS = ["#REF!", "#NAME?", "#VALUE!", "#N/A", "#DIV/0!", "#NUM!"];

function hasSpreadsheetError(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  const s = String(val).trim().toUpperCase();
  return EXCEL_ERROR_TOKENS.some((tok) => s.includes(tok));
}

function normalizeDateString(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    try {
      extractClaimYear(trimmed);
      return trimmed;
    } catch {
      return null;
    }
  }
  const dmy = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(trimmed);
  if (dmy) {
    const dd = dmy[1].padStart(2, "0");
    const mm = dmy[2].padStart(2, "0");
    const yyyy = dmy[3];
    const iso = `${yyyy}-${mm}-${dd}`;
    try {
      extractClaimYear(iso);
      return iso;
    } catch {
      return null;
    }
  }
  return null;
}

export async function GET() {
  try {
    await requireAdmin();
    const batches = await listImportBatches();
    return NextResponse.json({ batches });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = (await req.json()) as {
      mode: "validate" | "commit";
      importType: "yearly_allocation" | "historical_claims";
      fileName: string;
      rows: RawImportRow[];
    };

    const components = await listComponents();
    const compById = new Map(components.map((c) => [c.id, c]));
    const compByCode = new Map(components.map((c) => [c.code.toUpperCase(), c]));
    const compByName = new Map(components.map((c) => [c.name.toLowerCase(), c]));

    const seenKeys = new Set<string>();

    const evaluated = await Promise.all(
      body.rows.map(async (row) => {
        const errors: string[] = [];
        const warnings: string[] = [];

        for (const [k, v] of Object.entries(row)) {
          if (hasSpreadsheetError(v)) {
            errors.push(`Spreadsheet formula error in ${k}: ${String(v)}`);
          }
        }

        let matchedComp = row.componentId
          ? compById.get(Number(row.componentId))
          : undefined;
        if (!matchedComp && row.componentRef) {
          const ref = row.componentRef.trim();
          matchedComp =
            compByCode.get(ref.toUpperCase()) ||
            compByName.get(ref.toLowerCase());
        }
        if (!matchedComp) {
          errors.push(
            `Missing component mapping for "${row.componentRef || "blank"}"`
          );
        }

        if (body.importType === "yearly_allocation") {
          const yearNum = Number(row.year);
          const yQty = Number(row.yearlyQuantity);
          const sBal = Number(row.sourceBalance ?? 0);

          if (!Number.isInteger(yearNum) || yearNum < 2000 || yearNum > 2100) {
            errors.push(`Invalid year: "${row.year}"`);
          }
          if (!Number.isInteger(yQty) || yQty < 0) {
            errors.push(`Yearly quantity must be a non-negative integer`);
          }
          if (!Number.isInteger(sBal)) {
            errors.push(`Source balance must be an integer`);
          }

          if (matchedComp && Number.isInteger(yearNum)) {
            const dupKey = `${matchedComp.id}:${yearNum}`;
            if (seenKeys.has(dupKey)) {
              warnings.push(
                "Duplicate component & year row inside this import file"
              );
            }
            seenKeys.add(dupKey);

            const existing = await getAllocationForComponentYear(
              matchedComp.id,
              yearNum
            );
            if (existing) {
              warnings.push(
                `Allocation for ${matchedComp.code} (${yearNum}) already exists in database`
              );
            }
          }

          return {
            ...row,
            resolvedComponentId: matchedComp?.id ?? null,
            resolvedComponentLabel: matchedComp
              ? `${matchedComp.code} — ${matchedComp.name}`
              : null,
            normalizedYear: Number.isInteger(yearNum) ? yearNum : null,
            normalizedYearlyQuantity: Number.isInteger(yQty) ? yQty : null,
            normalizedSourceBalance: Number.isInteger(sBal) ? sBal : null,
            status:
              errors.length > 0
                ? ("error" as const)
                : warnings.length > 0
                ? ("duplicate" as const)
                : ("valid" as const),
            errors,
            warnings,
          };
        } else {
          const isoDate = normalizeDateString(row.claimDate);
          if (!isoDate) {
            errors.push(
              `Invalid or ambiguous claim date: "${row.claimDate || ""}"`
            );
          }
          const rawType = (row.claimType || "").trim();
          const normalizedType =
            rawType.toLowerCase() === "pertukaran"
              ? "Pertukaran"
              : rawType.toLowerCase() === "dummy"
              ? "Dummy"
              : rawType.toLowerCase() === "ber"
              ? "BER"
              : null;
          if (!normalizedType) {
            errors.push(
              `Unsupported claim type: "${row.claimType || ""}"`
            );
          }
          const qty = Number(row.quantity);
          if (!Number.isInteger(qty) || qty <= 0) {
            errors.push(`Claim quantity must be a positive integer`);
          }
          const unitPrice =
            row.unitPrice !== undefined && row.unitPrice !== ""
              ? Number(row.unitPrice)
              : matchedComp?.default_unit_price;
          if (
            unitPrice === undefined ||
            !Number.isFinite(unitPrice) ||
            unitPrice < 0
          ) {
            errors.push(`Invalid unit price`);
          }

          if (matchedComp && isoDate && normalizedType && Number.isInteger(qty)) {
            const dupKey = `${isoDate}:${matchedComp.id}:${normalizedType}:${qty}`;
            if (seenKeys.has(dupKey)) {
              warnings.push(
                "Duplicate-looking claim row inside this import file"
              );
            }
            seenKeys.add(dupKey);

            const existingRef = await findDuplicateClaimReference(
              isoDate,
              matchedComp.id,
              normalizedType,
              qty
            );
            if (existingRef) {
              warnings.push(
                `Potential duplicate of existing claim ${existingRef}`
              );
            }
          }

          return {
            ...row,
            resolvedComponentId: matchedComp?.id ?? null,
            resolvedComponentLabel: matchedComp
              ? `${matchedComp.code} — ${matchedComp.name}`
              : null,
            normalizedDate: isoDate,
            normalizedType,
            normalizedQuantity: Number.isInteger(qty) ? qty : null,
            normalizedUnitPrice: unitPrice ?? null,
            status:
              errors.length > 0
                ? ("error" as const)
                : warnings.length > 0
                ? ("duplicate" as const)
                : ("valid" as const),
            errors,
            warnings,
          };
        }
      })
    );

    if (body.mode === "validate") {
      return NextResponse.json({
        rows: evaluated,
        summary: {
          total: evaluated.length,
          valid: evaluated.filter((r) => r.status === "valid").length,
          duplicate: evaluated.filter((r) => r.status === "duplicate").length,
          error: evaluated.filter((r) => r.status === "error").length,
        },
      });
    }

    let savedCount = 0;
    let skippedCount = 0;
    const commitErrors: Array<{ rowNumber: number; error: string }> = [];

    for (const row of evaluated) {
      if (row.status === "error" || !row.resolvedComponentId) {
        skippedCount += 1;
        if (row.errors.length > 0) {
          commitErrors.push({
            rowNumber: row.rowNumber,
            error: row.errors.join("; "),
          });
        }
        continue;
      }

      if (body.importType === "yearly_allocation") {
        const r = row as typeof row & {
          normalizedYear: number;
          normalizedYearlyQuantity: number;
          normalizedSourceBalance: number;
        };
        if (row.status === "duplicate") {
          skippedCount += 1;
          commitErrors.push({
            rowNumber: row.rowNumber,
            error: row.warnings.join("; "),
          });
          continue;
        }
        await insertImportedAllocationAndAudit({
          component_id: row.resolvedComponentId,
          year: r.normalizedYear,
          yearly_quantity: r.normalizedYearlyQuantity,
          source_balance: r.normalizedSourceBalance,
          notes: row.notes || `Imported from ${body.fileName}`,
        });
        savedCount += 1;
      } else {
        const r = row as typeof row & {
          normalizedDate: string;
          normalizedType: ClaimType;
          normalizedQuantity: number;
          normalizedUnitPrice: number | null;
        };
        if (row.status === "duplicate") {
          skippedCount += 1;
          commitErrors.push({
            rowNumber: row.rowNumber,
            error: row.warnings.join("; "),
          });
          continue;
        }
        try {
          await submitClaimAtomic(
            {
              claim_date: r.normalizedDate,
              component_id: row.resolvedComponentId,
              claim_type: r.normalizedType,
              quantity: r.normalizedQuantity,
              unit_price_override: r.normalizedUnitPrice ?? undefined,
              notes: row.notes || `Imported from ${body.fileName}`,
            },
            admin
          );
          savedCount += 1;
        } catch (err) {
          skippedCount += 1;
          commitErrors.push({
            rowNumber: row.rowNumber,
            error: err instanceof Error ? err.message : "Failed to save row",
          });
        }
      }
    }

    const batchStatus =
      savedCount === 0 && evaluated.length > 0
        ? "failed"
        : skippedCount > 0
        ? "partial"
        : "completed";

    const batchId = await recordImportBatch(
      {
        fileName: body.fileName,
        importType: body.importType,
        totalRows: evaluated.length,
        savedRows: savedCount,
        skippedRows: skippedCount,
        status: batchStatus,
        commitErrors,
      },
      admin
    );

    return NextResponse.json({
      batchId,
      status: batchStatus,
      totalRows: evaluated.length,
      savedRows: savedCount,
      skippedRows: skippedCount,
      commitErrors,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
