import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { updateEquipmentModel } from "@/lib/db";
import { equipmentModelSchema } from "@/lib/validators";
import { handleApiError } from "@/lib/api-utils";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = equipmentModelSchema.parse(body);
    const updated = await updateEquipmentModel(Number(id), parsed, admin);
    return NextResponse.json({ equipment_model: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
