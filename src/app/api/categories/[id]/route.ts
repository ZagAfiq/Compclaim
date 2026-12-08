import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { deleteCategory, updateCategory } from "@/lib/db";
import { categorySchema } from "@/lib/validators";
import { handleApiError, parsePositiveIntId } from "@/lib/api-utils";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const categoryId = parsePositiveIntId(id, "category ID");
    const body = await req.json();
    const parsed = categorySchema.parse(body);
    const updated = await updateCategory(categoryId, parsed, admin);
    return NextResponse.json({ category: updated });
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
    const categoryId = parsePositiveIntId(id, "category ID");
    await deleteCategory(categoryId, admin);
    return NextResponse.json({ ok: true, deletedId: categoryId });
  } catch (err) {
    return handleApiError(err);
  }
}
