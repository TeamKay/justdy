import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { GraduationCap } from "lucide-react";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import CompleteLearnerGradeForm from "@/app/_components/CompleteLearnerGradeForm";

export default async function CompleteLearnerProfilePage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    redirect("/auth?mode=signin");
  }

  const user = await prisma.user.findUnique({
    where: {
      id: session.user.id,
    },
    select: {
      id: true,
      role: true,
      status: true,
      studentProfile: {
        select: {
          gradeLevel: true,
        },
      },
    },
  });

  if (!user || user.role !== "LEARNER") {
    redirect("/");
  }

  if (user.status !== "Active") {
    redirect("/auth?mode=signin");
  }

  if (user.studentProfile?.gradeLevel) {
    redirect("/");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <GraduationCap className="h-7 w-7 text-primary" />
          </div>
        </div>

        <h1 className="text-center text-2xl font-bold tracking-tight text-foreground">
          Complete your learner profile
        </h1>

        <p className="mt-3 text-center text-sm leading-6 text-muted-foreground">
          Select your current grade so Justdy can show you learning activities
          and daily challenges appropriate for your level.
        </p>

        <div className="mt-8">
          <CompleteLearnerGradeForm />
        </div>
      </section>
    </main>
  );
}