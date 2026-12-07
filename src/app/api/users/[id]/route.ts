import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { updateUser } from "@/lib/db";
import { updateUserSchema } from "@/lib/validators";
import { handleApiError } from "@/lib/api-utils";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateUserSchema.parse(body);
    const updated = await updateUser(Number(id), parsed, admin);
    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
