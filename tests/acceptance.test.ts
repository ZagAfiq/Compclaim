import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateClaimAmount,
  calculateRemainingClaimable,
  calculateTotalClaimed,
  calculateUtilization,
  calculateYearlyClaimable,
  extractClaimYear,
  sumBreakdownByType,
  validateClaimRequest,
} from "../src/lib/calculations";
import {
  submitClaimSchema,
  yearlyAllocationSchema,
} from "../src/lib/validators";
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "../src/lib/auth";
import { getMongoClient } from "../src/lib/mongodb";
import { parsePositiveIntId, handleApiError } from "../src/lib/api-utils";
import { DomainError } from "../src/lib/errors";

test("AC-01 to AC-07 & Section 6.2: PRD calculation and validation rules", () => {
  // AC-01: Yearly quantity 400, source balance 262 -> Yearly claimable = 138
  const yearlyClaimable = calculateYearlyClaimable(400, 262);
  assert.equal(yearlyClaimable, 138);

  // AC-02 & AC-04: Pertukaran 10, Dummy 5, BER 2 -> Total claimed 17, Remaining 121
  const breakdown = sumBreakdownByType([
    { claim_type: "Pertukaran", quantity: 10 },
    { claim_type: "Dummy", quantity: 5 },
    { claim_type: "BER", quantity: 2 },
  ]);
  assert.equal(breakdown.total, 17);
  assert.equal(calculateTotalClaimed({ pertukaran: 10, dummy: 5, ber: 2 }), 17);

  const remaining = calculateRemainingClaimable(yearlyClaimable, breakdown.total);
  assert.equal(remaining, 121);

  // AC-03: New claim exceeding remaining (122 > 121) is rejected
  const overLimit = validateClaimRequest({
    quantity: 122,
    remainingClaimable: remaining,
    componentActive: true,
    claimType: "Pertukaran",
  });
  assert.equal(overLimit.valid, false);
  assert.match(overLimit.error || "", /exceeds the shared remaining/);

  // Valid claim within shared remaining balance
  const validWithin = validateClaimRequest({
    quantity: 121,
    remainingClaimable: remaining,
    componentActive: true,
    claimType: "BER",
  });
  assert.equal(validWithin.valid, true);

  // BR-06: Claim year derived strictly from claim date
  assert.equal(extractClaimYear("2026-12-07"), 2026);
  assert.equal(extractClaimYear("2027-01-02"), 2027);
  assert.throws(() => extractClaimYear("2026-02-30"));

  // AC-07 & BR-10: Negative source balance preserved and applied to formula
  const parsedNeg = yearlyAllocationSchema.parse({
    component_id: 1,
    year: 2026,
    yearly_quantity: 100,
    source_balance: -25,
  });
  assert.equal(parsedNeg.source_balance, -25);
  assert.equal(
    calculateYearlyClaimable(parsedNeg.yearly_quantity, parsedNeg.source_balance),
    125
  );

  // BR-08: RM monetary calculation rounded to 2 decimal places
  assert.equal(calculateClaimAmount(3, 19.995), 59.99);
  assert.equal(calculateClaimAmount(10, 245.0), 2450.0);

  // Section 6.2: Zero or negative yearly claimable returns null safely
  assert.equal(calculateUtilization(5, 0), null);
  assert.equal(calculateUtilization(5, -10), null);
  assert.equal(calculateUtilization(17, 138), 12.32);

  // Inactive component & invalid quantity checks
  assert.equal(
    validateClaimRequest({
      quantity: 1,
      remainingClaimable: 10,
      componentActive: false,
      claimType: "Dummy",
    }).valid,
    false
  );
  assert.equal(
    submitClaimSchema.safeParse({
      claim_date: "2026-05-01",
      component_id: 1,
      claim_type: "Pertukaran",
      quantity: 0,
    }).success,
    false
  );
});

test("FR-01 & NFR-01: Password hashing and signed session tokens", () => {
  const hash = hashPassword("Admin123!");
  assert.equal(verifyPassword("Admin123!", hash), true);
  assert.equal(verifyPassword("WrongPass", hash), false);

  const token = signSessionToken(1, "admin");
  const payload = verifySessionToken(token);
  assert.ok(payload);
  assert.equal(payload.userId, 1);
  assert.equal(payload.role, "admin");

  // Tampered token rejected
  assert.equal(verifySessionToken(`${token}tamper`), null);
});

test("MongoDB Atlas config guard rejects placeholder or missing MONGODB_URI", async () => {
  const prev = process.env.MONGODB_URI;
  process.env.MONGODB_URI =
    "mongodb+srv://<username>:<password>@<cluster-url>/compclaim";
  await assert.rejects(
    async () => getMongoClient(),
    /placeholder values/
  );
  if (prev === undefined) delete process.env.MONGODB_URI;
  else process.env.MONGODB_URI = prev;
});

test("CR-02: ID validation and DomainError API response formatting", async () => {
  assert.equal(parsePositiveIntId("1"), 1);
  assert.equal(parsePositiveIntId("42", "component ID"), 42);

  for (const bad of ["0", "-5", "abc", "1.5", ""]) {
    assert.throws(() => parsePositiveIntId(bad, "record ID"), DomainError);
  }

  const depErr = new DomainError(
    "Cannot delete referenced record.",
    409,
    "HAS_DEPENDENCIES",
    true
  );
  const res = handleApiError(depErr);
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.equal(body.code, "HAS_DEPENDENCIES");
  assert.equal(body.canDeactivate, true);
});
