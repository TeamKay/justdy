
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { auth } from "@/lib/auth";
import {
  CAPABILITIES,
  hasCapability,
} from "@/lib/auth/capabilities";

import {
  SidebarInset,
  SidebarProvider,
} from "@/app/_components/ui/sidebar";

import { SidebarReopenTrigger } from "@/app/_components/sidebar/SidebarReopenTrigger";
import { AppSidebar } from "@/app/_components/sidebar/dashboard-sidebar";

export const metadata: Metadata = {
  title: "Justdy | Dashboard",
  description: "Your Justdy learning and teaching workspace.",
};

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    redirect("/auth?mode=signin");
  }

  // Resolve permissions on the server.
  // Do not rely on client-side role checks for teaching access.
  const [isLearner, isTeacher] = await Promise.all([
    hasCapability(session.user.id, CAPABILITIES.LEARN),
    hasCapability(session.user.id, CAPABILITIES.TEACH),
  ]);

  // Administrator status is a separate privilege.
  // An inactive account must not receive administrator navigation.
  const normalizedRole = String(
    (session.user as { role?: unknown }).role ?? "",
  )
    .trim()
    .toUpperCase();

  const isAdmin = normalizedRole === "ADMIN" && isLearner;

  // Inactive accounts cannot access dashboard capabilities.
  if (!isLearner) {
    redirect("/auth?mode=signin");
  }

  const sidebarCapabilities = {
    isLearner,
    isTeacher,
    isAdmin,
  };

  return (
    <SidebarProvider
      defaultOpen={true}
      className="
        flex h-dvh min-h-0 w-full
        overflow-hidden
        bg-[#F7FAF6] text-[#20372A]
      "
    >
      <Suspense fallback={null}>
        <AppSidebar capabilities={sidebarCapabilities} />
      </Suspense>

      <SidebarInset
        className="
          relative flex h-dvh min-h-0 min-w-0
          flex-1 flex-col overflow-hidden
          bg-[#F8FAF7]
          shadow-none
        "
      >
        <SidebarReopenTrigger />

        <div
          className="
            min-h-0 min-w-0 flex-1
            overflow-x-hidden overflow-y-auto
            overscroll-y-contain
            scroll-smooth
          "
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
