import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { deleteEquipmentModel, updateEquipmentModel } from "@/lib/db";
import { equipmentModelSchema } from "@/lib/validators";
import { handleApiError, parsePositiveIntId } from "@/lib/api-utils";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const modelId = parsePositiveIntId(id, "equipment model ID");
    const body = await req.json();
    const parsed = equipmentModelSchema.parse(body);
    const updated = await updateEquipmentModel(modelId, parsed, admin);
    return NextResponse.json({ equipment_model: updated });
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
    const modelId = parsePositiveIntId(id, "equipment model ID");
    await deleteEquipmentModel(modelId, admin);
    return NextResponse.json({ ok: true, deletedId: modelId });
  } catch (err) {
    return handleApiError(err);
  }
}
