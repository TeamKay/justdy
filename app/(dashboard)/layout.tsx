
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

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

import { AppSidebar } from "../_components/sidebar/dashboard-sidebar";
import { DashboardHeader } from "../_components/sidebar/dashboard-header";

export const metadata: Metadata = {
  title: "Dashboard | Justdy",
  description:
    "Manage your Justdy learning, courses, students, and educational activities.",
};

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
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
    <SidebarProvider
      defaultOpen={true}
      className="min-h-svh w-full bg-[#eef0f5]"
    >
      <Suspense fallback={null}>
        <AppSidebar capabilities={sidebarCapabilities} />
      </Suspense>

      <SidebarInset className="min-h-svh min-w-0 bg-[#eef0f5]">
        <DashboardHeader />

        <main className="min-h-0 flex-1 bg-[#eef0f5]">
          <div className="mx-auto min-h-full w-full max-w-[1600px] px-0 py-0">
            {children}
          </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
