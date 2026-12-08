import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { deleteYearlyAllocation, updateYearlyAllocation } from "@/lib/db";
import { yearlyAllocationSchema } from "@/lib/validators";
import { handleApiError, parsePositiveIntId } from "@/lib/api-utils";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const allocationId = parsePositiveIntId(id, "allocation ID");
    const body = await req.json();
    const parsed = yearlyAllocationSchema
      .pick({ yearly_quantity: true, source_balance: true, notes: true })
      .parse(body);
    const allocation = await updateYearlyAllocation(allocationId, parsed, admin);
    return NextResponse.json({ allocation });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const allocationId = parsePositiveIntId(id, "allocation ID");
    await deleteYearlyAllocation(allocationId, admin);
    return NextResponse.json({ ok: true, deletedId: allocationId });
  } catch (err) {
    return handleApiError(err);
  }
}
