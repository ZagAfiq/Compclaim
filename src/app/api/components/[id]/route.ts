import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { deleteComponent, updateComponent } from "@/lib/db";
import { componentSchema } from "@/lib/validators";
import { handleApiError, parsePositiveIntId } from "@/lib/api-utils";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const componentId = parsePositiveIntId(id, "component ID");
    const body = await req.json();
    const parsed = componentSchema.parse(body);
    const updated = await updateComponent(componentId, parsed, admin);
    return NextResponse.json({ component: updated });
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
    const componentId = parsePositiveIntId(id, "component ID");
    await deleteComponent(componentId, admin);
    return NextResponse.json({ ok: true, deletedId: componentId });
  } catch (err) {
    return handleApiError(err);
  }
}
