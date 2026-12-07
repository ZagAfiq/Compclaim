import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireUser } from "@/lib/auth";
import {
  createYearlyAllocation,
  getAvailableYears,
  listYearlyAllocations,
} from "@/lib/db";
import { yearlyAllocationSchema } from "@/lib/validators";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const year = req.nextUrl.searchParams.get("year");
    const categoryId = req.nextUrl.searchParams.get("categoryId");
    const componentId = req.nextUrl.searchParams.get("componentId");

    const [allocations, years] = await Promise.all([
      listYearlyAllocations({
        year: year ? Number(year) : undefined,
        categoryId: categoryId ? Number(categoryId) : undefined,
        componentId: componentId ? Number(componentId) : undefined,
      }),
      getAvailableYears(),
    ]);
    return NextResponse.json({ allocations, years });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const parsed = yearlyAllocationSchema.parse(body);
    const allocation = await createYearlyAllocation(parsed, admin);
    return NextResponse.json({ allocation }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
