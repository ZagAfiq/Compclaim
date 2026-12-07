import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import {
  getAvailableYears,
  queryClaimHistory,
  submitClaimAtomic,
} from "@/lib/db";
import { submitClaimSchema } from "@/lib/validators";
import { handleApiError } from "@/lib/api-utils";
import type { ClaimType } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const sp = req.nextUrl.searchParams;
    const year = sp.get("year") ? Number(sp.get("year")) : undefined;
    const month = sp.get("month") ? Number(sp.get("month")) : undefined;
    const categoryId = sp.get("categoryId")
      ? Number(sp.get("categoryId"))
      : undefined;
    const componentId = sp.get("componentId")
      ? Number(sp.get("componentId"))
      : undefined;
    const claimType = (sp.get("claimType") as ClaimType) || undefined;
    const status =
      (sp.get("status") as "active" | "cancelled") || undefined;
    const search = sp.get("search") || undefined;
    const page = sp.get("page") ? Number(sp.get("page")) : 1;
    const pageSize = sp.get("pageSize") ? Number(sp.get("pageSize")) : 50;

    const [result, years] = await Promise.all([
      queryClaimHistory(
        {
          year,
          month,
          categoryId,
          componentId,
          claimType,
          status,
          search,
          page,
          pageSize,
        },
        user
      ),
      getAvailableYears(),
    ]);
    return NextResponse.json({ ...result, years });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = submitClaimSchema.parse(body);
    const result = await submitClaimAtomic(parsed, user);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
