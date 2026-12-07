import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireUser } from "@/lib/auth";
import { createCategory, listCategories } from "@/lib/db";
import { categorySchema } from "@/lib/validators";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const onlyActive = req.nextUrl.searchParams.get("active") === "true";
    const categories = await listCategories(onlyActive);
    return NextResponse.json({ categories });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const parsed = categorySchema.parse(body);
    const created = await createCategory(parsed, admin);
    return NextResponse.json({ category: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
