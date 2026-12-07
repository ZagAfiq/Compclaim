import { redirect } from "next/navigation";
import { getSessionUser } from "./auth";
import type { UserProfile } from "./types";

export async function requirePageUser(): Promise<UserProfile> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function requirePageAdmin(): Promise<UserProfile> {
  const user = await requirePageUser();
  if (user.role !== "admin") {
    redirect("/");
  }
  return user;
}
