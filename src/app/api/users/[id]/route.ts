import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { deleteUser, updateUser } from "@/lib/db";
import { updateUserSchema } from "@/lib/validators";
import { handleApiError, parsePositiveIntId } from "@/lib/api-utils";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const targetId = parsePositiveIntId(id, "user ID");
    const body = await req.json();
    const parsed = updateUserSchema.parse(body);
    const updated = await updateUser(targetId, parsed, admin);
    return NextResponse.json({ user: updated });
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
    const targetId = parsePositiveIntId(id, "user ID");
    await deleteUser(targetId, admin);
    return NextResponse.json({ ok: true, deletedId: targetId });
  } catch (err) {
    return handleApiError(err);
  }
}
