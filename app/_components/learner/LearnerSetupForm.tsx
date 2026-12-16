
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveLearnerGrade, type GradeLevel } from "@/app/actions/learning-profile";

const GRADE_LEVELS: GradeLevel[] = [
  "Pre-K",
  "Kindergarten",
  "Grade 1",
  "Grade 2",
  "Grade 3",
  "Grade 4",
  "Grade 5",
  "Grade 6",
  "Grade 7",
  "Grade 8",
  "Grade 9",
  "Grade 10",
  "Grade 11",
  "Grade 12",
];

type LearnerSetupFormProps = {
  initialGrade?: string | null;
  nextPath: string;
};

export default function LearnerSetupForm({
  initialGrade,
  nextPath,
}: LearnerSetupFormProps) {
  const router = useRouter();
  const [gradeLevel, setGradeLevel] = useState(initialGrade ?? "");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!gradeLevel) {
      setError("Please select your current grade or learning level.");
      return;
    }

    startTransition(async () => {
      const result = await saveLearnerGrade(gradeLevel);

      if (!result.success) {
        setError(result.error ?? "We couldn't save your learning level.");
        return;
      }

      router.replace(nextPath);
      router.refresh();
    });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAF7] px-4 py-12">
      <section className="w-full max-w-xl rounded-2xl border border-[#E4EAE2] bg-white p-6 shadow-sm sm:p-9">
        <div className="mb-7">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#9A7049]">
            Justdy Learning
          </p>

          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#20372A]">
            Set up your learning profile
          </h1>

          <p className="mt-3 text-sm leading-6 text-gray-600">
            Tell us your current grade or learning level so we can provide
            learning materials and activities appropriate to you.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="gradeLevel"
              className="mb-2 block text-sm font-semibold text-[#20372A]"
            >
              What grade or learning level are you currently in?
            </label>

            <select
              id="gradeLevel"
              name="gradeLevel"
              value={gradeLevel}
              onChange={(event) => setGradeLevel(event.target.value)}
              disabled={isPending}
              required
              className="h-12 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 outline-none transition focus:border-[#9A7049] focus:ring-2 focus:ring-[#9A7049]/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="" disabled>
                Select your grade or learning level
              </option>

              {GRADE_LEVELS.map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </select>
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isPending || !gradeLevel}
            className="flex h-12 w-full items-center justify-center rounded-lg bg-[#20372A] px-5 text-sm font-semibold text-white transition hover:bg-[#2E4B39] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Saving your profile..." : "Save and continue"}
          </button>

          <p className="text-center text-xs leading-5 text-gray-500">
            You can update your learning level later if it changes.
          </p>
        </form>
      </section>
    </main>
  );
}
