import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireUser } from "@/lib/auth";
import { createEquipmentModel, listEquipmentModels } from "@/lib/db";
import { equipmentModelSchema } from "@/lib/validators";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requireUser();
    const equipment_models = await listEquipmentModels();
    return NextResponse.json({ equipment_models });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const parsed = equipmentModelSchema.parse(body);
    const created = await createEquipmentModel(parsed, admin);
    return NextResponse.json({ equipment_model: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
