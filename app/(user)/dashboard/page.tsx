
import { getDashboardData } from "@/app/(user)/dashboard/dashboard-data";
import LearnerDashboard from "@/app/_components/LearnerDashboard";
import TeacherDashboard from "@/app/_components/TeacherDashboard";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const data = await getDashboardData();
  const { account } = data;

  // Every active account has learner access.
  // Complete the learner profile before showing the dashboard.
  if (account.isLearner && !account.hasLearningProfile) {
    redirect("/learner/setup?next=%2Fdashboard");
  }

  const hasDashboard = account.isLearner || account.isTeacher;

  if (!hasDashboard) {
    redirect("/auth?mode=signin");
  }

  return (
    <main className="min-h-screen bg-[#FAFCF7]">
      <div className="mx-auto w-full max-w-7xl space-y-8 px-4 pb-8 pt-16 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        {/* Shared dashboard welcome */}
        <header className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight">
            Welcome back, {account.name.split(" ")[0]}.
          </h1>

          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground sm:text-base">
            Everything you need for learning, teaching, and managing your
            Justdy experience in one place.
          </p>
        </header>

        {/* Learner dashboard */}
        {account.isLearner ? (
          <section className="mb-12">
            <LearnerDashboard
              account={account}
              upcoming={data.learnerUpcoming}
              activities={data.learningActivities}
              completedSessions={data.learnerCompletedSessions}
              showWelcome={false}
            />
          </section>
        ) : null}

        {/* Verified teacher dashboard */}
        {account.isTeacher ? (
          <section>
            <TeacherDashboard
              account={account}
              upcoming={data.teacherUpcoming}
              completedSessions={data.teacherCompletedSessions}
              showWelcome={false}
            />
          </section>
        ) : null}
      </div>
    </main>
  );
}
