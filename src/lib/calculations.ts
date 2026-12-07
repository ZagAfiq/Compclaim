import type { ClaimType } from "./types";

/**
 * Round a monetary amount in RM to 2 decimal places using standard half-up rounding.
 */
export function roundRM(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Format a numeric value as Malaysian Ringgit (RM).
 */
export function formatRM(value: number): string {
  const rounded = roundRM(value);
  return `RM ${rounded.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * BR-03 & BR-10: Yearly Claimable = Yearly Quantity - Source Balance.
 * Negative source balances are preserved and increase claimable capacity accordingly.
 */
export function calculateYearlyClaimable(
  yearlyQuantity: number,
  sourceBalance: number
): number {
  return yearlyQuantity - sourceBalance;
}

/**
 * BR-04: Total Claimed = Pertukaran + Dummy + BER.
 */
export function calculateTotalClaimed(breakdown: {
  pertukaran: number;
  dummy: number;
  ber: number;
}): number {
  return breakdown.pertukaran + breakdown.dummy + breakdown.ber;
}

/**
 * BR-05: Remaining Claimable = Yearly Claimable - Total Claimed.
 */
export function calculateRemainingClaimable(
  yearlyClaimable: number,
  totalClaimed: number
): number {
  return yearlyClaimable - totalClaimed;
}

/**
 * BR-08: Claim Amount = Claim Quantity * Unit Price (RM, 2 decimal places).
 */
export function calculateClaimAmount(
  quantity: number,
  unitPrice: number
): number {
  return roundRM(quantity * unitPrice);
}

/**
 * Section 6.2: Utilization (%) = (Total Claimed / Yearly Claimable) * 100.
 * Safely handles zero or negative yearlyClaimable without invalid division results.
 */
export function calculateUtilization(
  totalClaimed: number,
  yearlyClaimable: number
): number | null {
  if (!Number.isFinite(yearlyClaimable) || yearlyClaimable <= 0) {
    return null;
  }
  return roundRM((totalClaimed / yearlyClaimable) * 100);
}

/**
 * Format utilization percentage safely for UI display.
 */
export function formatUtilization(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) {
    return "N/A";
  }
  return `${pct.toFixed(1)}%`;
}

/**
 * BR-06: Determine claim year strictly from claim date (YYYY-MM-DD).
 */
export function extractClaimYear(claimDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(claimDate.trim());
  if (!match) {
    throw new Error("Invalid claim date format. Expected YYYY-MM-DD.");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() + 1 !== month ||
    dt.getUTCDate() !== day
  ) {
    throw new Error("Invalid calendar date.");
  }
  return year;
}

export interface ClaimValidationInput {
  quantity: number;
  remainingClaimable: number | null;
  componentActive: boolean;
  claimType: string;
}

export interface ClaimValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * BR-07 & Section 11: Authoritative claim validation logic shared by preview and server.
 */
export function validateClaimRequest(
  input: ClaimValidationInput
): ClaimValidationResult {
  if (!input.componentActive) {
    return {
      valid: false,
      error: "Selected component is inactive and cannot be claimed.",
    };
  }
  if (
    input.claimType !== "Pertukaran" &&
    input.claimType !== "Dummy" &&
    input.claimType !== "BER"
  ) {
    return {
      valid: false,
      error: `Unsupported claim type "${input.claimType}". Must be Pertukaran, Dummy, or BER.`,
    };
  }
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    return {
      valid: false,
      error: "Claim quantity must be a whole number greater than zero.",
    };
  }
  if (input.remainingClaimable === null) {
    return {
      valid: false,
      error: "No yearly allocation exists for the selected component and year.",
    };
  }
  if (input.quantity > input.remainingClaimable) {
    return {
      valid: false,
      error: `Requested quantity (${input.quantity}) exceeds the shared remaining yearly allocation (${input.remainingClaimable}).`,
    };
  }
  return { valid: true };
}

export function sumBreakdownByType(
  rows: Array<{ claim_type: ClaimType; quantity: number }>
): { pertukaran: number; dummy: number; ber: number; total: number } {
  let pertukaran = 0;
  let dummy = 0;
  let ber = 0;
  for (const r of rows) {
    if (r.claim_type === "Pertukaran") pertukaran += r.quantity;
    else if (r.claim_type === "Dummy") dummy += r.quantity;
    else if (r.claim_type === "BER") ber += r.quantity;
  }
  return {
    pertukaran,
    dummy,
    ber,
    total: calculateTotalClaimed({ pertukaran, dummy, ber }),
  };
}
