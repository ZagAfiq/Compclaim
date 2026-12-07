import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireUser } from "@/lib/auth";
import { createComponent, listComponents } from "@/lib/db";
import { componentSchema } from "@/lib/validators";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const categoryId = req.nextUrl.searchParams.get("categoryId");
    const status = req.nextUrl.searchParams.get("status") as
      | "active"
      | "inactive"
      | null;
    const search = req.nextUrl.searchParams.get("search") || undefined;
    const components = await listComponents({
      categoryId: categoryId ? Number(categoryId) : undefined,
      status: status || undefined,
      search,
    });
    return NextResponse.json({ components });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const parsed = componentSchema.parse(body);
    const created = await createComponent(parsed, admin);
    return NextResponse.json({ component: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
