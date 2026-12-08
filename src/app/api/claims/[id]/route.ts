import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import {
  correctOrCancelClaimAtomic,
  getClaimById,
  getSettings,
} from "@/lib/db";
import { updateClaimSchema } from "@/lib/validators";
import { handleApiError, parsePositiveIntId } from "@/lib/api-utils";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const claimId = parsePositiveIntId(id, "claim ID");
    const claim = await getClaimById(claimId);
    if (!claim) {
      return NextResponse.json({ error: "Claim not found" }, { status: 404 });
    }
    const settings = await getSettings();
    if (
      user.role !== "admin" &&
      settings.staff_claim_visibility === "own" &&
      claim.created_by !== user.id
    ) {
      throw new AuthError("Access denied for this claim record", 403);
    }
    return NextResponse.json({ claim });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const claimId = parsePositiveIntId(id, "claim ID");
    const existing = await getClaimById(claimId);
    if (!existing) {
      return NextResponse.json({ error: "Claim not found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = updateClaimSchema.parse(body);

    const settings = await getSettings();
    const staffAllowedOwnCancel =
      parsed.action === "cancel" &&
      settings.allow_staff_cancel_own === "true" &&
      existing.created_by === user.id;

    if (user.role !== "admin" && !staffAllowedOwnCancel) {
      throw new AuthError(
        "Only Admin can correct or cancel claims under current policy",
        403
      );
    }

    const updated = await correctOrCancelClaimAtomic(claimId, parsed, user);
    return NextResponse.json({ claim: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
