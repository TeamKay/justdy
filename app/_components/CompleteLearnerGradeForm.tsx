"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader, Save } from "lucide-react";
import { Button } from "@/app/_components/ui/button";
import { completeLearnerGrade } from "@/app/actions/complete-learner-grade";

export default function CompleteLearnerGradeForm() {
  const router = useRouter();
  const [gradeLevel, setGradeLevel] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!gradeLevel) {
      toast.error("Please select your grade level.");
      return;
    }

    startTransition(async () => {
      const result = await completeLearnerGrade(gradeLevel);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success("Your learner profile is complete.");
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label
          htmlFor="gradeLevel"
          className="mb-2 block text-sm font-semibold text-foreground"
        >
          Your current grade
        </label>

        <select
          id="gradeLevel"
          name="gradeLevel"
          required
          value={gradeLevel}
          onChange={(event) => setGradeLevel(event.target.value)}
          className="h-12 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="" disabled>
            Select your grade level
          </option>

          {Array.from({ length: 12 }, (_, index) => {
            const grade = `Grade${index + 1}`;

            return (
              <option key={grade} value={grade}>
                Grade {index + 1}
              </option>
            );
          })}
        </select>
      </div>

      <Button
        type="submit"
        disabled={isPending || !gradeLevel}
        className="h-12 w-full"
      >
        {isPending ? (
          <>
            <Loader className="mr-2 h-4 w-4 animate-spin" />
            Saving profile...
          </>
        ) : (
          <>
            <Save className="mr-2 h-4 w-4" />
            Save and continue
          </>
        )}
      </Button>
    </form>
  );
}