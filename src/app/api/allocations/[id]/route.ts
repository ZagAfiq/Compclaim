import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { updateYearlyAllocation } from "@/lib/db";
import { yearlyAllocationSchema } from "@/lib/validators";
import { handleApiError } from "@/lib/api-utils";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = yearlyAllocationSchema
      .pick({ yearly_quantity: true, source_balance: true, notes: true })
      .parse(body);
    const allocation = await updateYearlyAllocation(Number(id), parsed, admin);
    return NextResponse.json({ allocation });
  } catch (err) {
    return handleApiError(err);
  }
}
