
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  CAPABILITIES,
  hasCapability,
} from "@/lib/auth/capabilities";

import {
  SidebarInset,
  SidebarProvider,
} from "@/app/_components/ui/sidebar";

import { AppSidebar } from "./sidebar/dashboard-sidebar";

export const dynamic = "force-dynamic";

export default async function DashboardShell({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    redirect("/auth?mode=signin");
  }

  const user = await prisma.user.findUnique({
    where: {
      id: session.user.id,
    },
    select: {
      id: true,
      role: true,
      email: true,
      emailVerified: true,
    },
  });

  if (!user) {
    redirect("/auth?mode=signin");
  }

  if (!user.emailVerified) {
    redirect(
      `/verify-request?email=${encodeURIComponent(user.email)}`,
    );
  }

  const [isLearner, isTeacher] = await Promise.all([
    hasCapability(user.id, CAPABILITIES.LEARN),
    hasCapability(user.id, CAPABILITIES.TEACH),
  ]);

  if (!isLearner) {
    redirect("/auth?mode=signin");
  }

  const normalizedRole = String(user.role ?? "")
    .trim()
    .toUpperCase();

  const sidebarCapabilities = {
    isLearner,
    isTeacher,
    isAdmin: normalizedRole === "ADMIN" && isLearner,
  };

  return (
    <SidebarProvider>
      <AppSidebar capabilities={sidebarCapabilities} />

      <SidebarInset>
        <main className="min-h-screen bg-white">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
