
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import LearnerSetupForm from "@/app/_components/learner/LearnerSetupForm";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  CAPABILITIES,
  hasCapability,
} from "@/lib/auth/capabilities";

export const dynamic = "force-dynamic";

type LearnerSetupPageProps = {
  searchParams: Promise<{
    next?: string | string[];
  }>;
};

function getSafeNextPath(value?: string | string[]) {
  const candidate = Array.isArray(value) ? value[0] : value;

  const allowedPaths = [
    "/dashboard",
    "/dashboard/learner",
    "/dashboard/progress",
    "/dashboard/sessions",
  ];

  if (!candidate) {
    return "/dashboard";
  }

  const pathname = candidate.split("?")[0];

  if (!allowedPaths.includes(pathname)) {
    return "/dashboard";
  }

  return candidate;
}

export default async function LearnerSetupPage({
  searchParams,
}: LearnerSetupPageProps) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    redirect("/auth?mode=signin");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      emailVerified: true,
      studentProfile: {
        select: {
          gradeLevel: true,
        },
      },
    },
  });

  if (!user) {
    redirect("/auth?mode=signin");
  }

  const canLearn = await hasCapability(
    user.id,
    CAPABILITIES.LEARN,
  );

  if (!canLearn) {
    redirect("/auth?mode=signin");
  }

  if (!user.emailVerified) {
    redirect(
      `/verify-request?email=${encodeURIComponent(user.email)}`,
    );
  }

  const params = await searchParams;
  const nextPath = getSafeNextPath(params.next);

  if (user.studentProfile?.gradeLevel?.trim()) {
    redirect(nextPath);
  }

  return (
    <LearnerSetupForm
      initialGrade={user.studentProfile?.gradeLevel}
      nextPath={nextPath}
    />
  );
}
