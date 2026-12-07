import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { updateCategory } from "@/lib/db";
import { categorySchema } from "@/lib/validators";
import { handleApiError } from "@/lib/api-utils";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = categorySchema.parse(body);
    const updated = await updateCategory(Number(id), parsed, admin);
    return NextResponse.json({ category: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
