import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { updateComponent } from "@/lib/db";
import { componentSchema } from "@/lib/validators";
import { handleApiError } from "@/lib/api-utils";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = componentSchema.parse(body);
    const updated = await updateComponent(Number(id), parsed, admin);
    return NextResponse.json({ component: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
