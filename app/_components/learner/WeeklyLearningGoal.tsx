
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Target } from "lucide-react";
import { saveWeeklyLearningTarget } from "@/app/actions/learning-profile";

type Props = {
  target: number;
  completed: number;
  percentage: number;
  remaining: number;
};

export default function WeeklyLearningGoal({
  target,
  completed,
  percentage,
  remaining,
}: Props) {
  const [selectedTarget, setSelectedTarget] = useState(String(target));
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleSave() {
    setMessage("");

    startTransition(async () => {
      const result = await saveWeeklyLearningTarget(
        Number(selectedTarget),
      );

     if (!result.success) {
        setMessage(
            result.error ?? "We couldn't update your weekly goal. Please try again.",
        );
        return;
        }

        setMessage(
        result.message ?? "Your weekly learning target has been updated.",
        );
      router.refresh();
    });
  }

  return (
    <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Target className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-foreground">
              Weekly learning goal
            </h2>
          </div>

          <p className="mt-2 text-sm text-muted-foreground">
            Set a realistic target and build a consistent learning routine.
          </p>
        </div>

        <div className="text-right">
          <p className="text-2xl font-bold tabular-nums text-foreground">
            {completed}/{target}
          </p>
          <p className="text-xs text-muted-foreground">
            Activities this week
          </p>
        </div>
      </div>

      <div
        className="mt-5 h-3 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Weekly learning goal progress"
      >
        <div
          className="h-full rounded-full bg-blue-600 transition-all"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>{percentage}% completed</span>
        <span>
          {remaining === 0
            ? "Weekly goal achieved!"
            : `${remaining} more to reach your goal`}
        </span>
      </div>

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <label className="flex-1 text-sm font-medium text-foreground">
          Weekly target
          <select
            value={selectedTarget}
            onChange={(event) => setSelectedTarget(event.target.value)}
            disabled={isPending}
            className="mt-2 block w-full rounded-xl border border-border bg-background px-3 py-2.5"
          >
            {Array.from({ length: 20 }, (_, index) => index + 1).map(
              (value) => (
                <option key={value} value={value}>
                  {value} {value === 1 ? "activity" : "activities"}
                </option>
              ),
            )}
          </select>
        </label>

        <button
          type="button"
          onClick={handleSave}
          disabled={isPending || Number(selectedTarget) === target}
          className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? "Saving..." : "Update goal"}
        </button>
      </div>

      {message ? (
        <p aria-live="polite" className="mt-3 text-sm text-muted-foreground">
          {message}
        </p>
      ) : null}
    </section>
  );
}
