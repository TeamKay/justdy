"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { learnerSignupSchema } from "@/lib/zodSchemas";
import { signupUser } from "@/app/actions/signup-user";

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@/app/_components/ui/form";
import { Input } from "@/app/_components/ui/input";
import { Button } from "@/app/_components/ui/button";

interface SignupPageProps {
  onSwitchToSignin?: () => void;
}

export function SignupPage({ onSwitchToSignin }: SignupPageProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

 const form = useForm<z.infer<typeof learnerSignupSchema>>({
  resolver: zodResolver(learnerSignupSchema),
  defaultValues: {
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    gradeLevel: undefined,
  },
});

 async function onSubmit(values: z.infer<typeof learnerSignupSchema>) {
    startTransition(async () => {
      try {
        const res = await signupUser(values);

        if (res.type === "exists_verified") {
          toast.error("Account already exists. Please log in.");
          onSwitchToSignin?.();
          return;
        }

       if (res.type === "exists_unverified") {
  toast.info(
    res.verificationEmailSent
      ? "Verification email requested. Check your inbox."
      : "Account exists but verification email could not be requested. Use the resend option.",
  );

  router.push(
    `/verify-request?email=${encodeURIComponent(
      values.email.trim().toLowerCase(),
    )}`,
  );

  return;
}

if (res.type === "created") {
  toast.success(
    res.verificationEmailSent
      ? "Account created. Verification email requested."
      : "Account created, but the verification email could not be requested. You can resend it.",
  );

  router.push(
    `/verify-request?email=${encodeURIComponent(
      values.email.trim().toLowerCase(),
    )}`,
  );

  return;
}

        toast.error("Something went wrong. Please try again.");
      } catch (error) {
        console.error("SIGNUP ERROR:", error);
        toast.error("Unable to create your account. Please try again.");
      }
    });
  }

  const getStrength = (pass: string) => {
    let score = 0;
    if (!pass) return score;
    if (pass.length >= 8) score++;
    if (/[A-Z]/.test(pass)) score++;
    if (/[0-9]/.test(pass)) score++;
    if (/[^A-Za-z0-9]/.test(pass)) score++;
    return score;
  };

  const strength = getStrength(password);

  const strengthColors = [
    "bg-stone-300",
    "bg-red-500",
    "bg-orange-500",
    "bg-amber-500",
    "bg-emerald-600",
  ];

  return (
    <div className="w-full text-stone-900">
      <div className="mb-6 text-center">
       

        <h2 className="text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl">
          Create your account
        </h2>

        <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
          Create your Justdy learner account.
        </p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <Input
                    placeholder="Full Name"
                    autoComplete="name"
                    {...field}
                    className="h-10 rounded-[6px_11px_7px_10px] border border-stone-300/90 bg-white/90 text-sm text-stone-900 placeholder:text-stone-400 focus-visible:border-teal-600 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-teal-400/35"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <Input
                    type="email"
                    placeholder="Email Address"
                    autoComplete="email"
                    {...field}
                    className="h-10 rounded-[10px_6px_11px_7px] border border-stone-300/90 bg-white/90 text-sm text-stone-900 placeholder:text-stone-400 focus-visible:border-teal-600 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-teal-400/35"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="gradeLevel"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <select
                    {...field}
                    value={field.value ?? ""}
                    className="h-10 w-full rounded-[10px_7px_11px_6px] border border-stone-300/90 bg-white/90 px-3 text-sm text-stone-900 focus-visible:border-teal-600 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/35"
                  >
                    <option value="" disabled>
                      Select your grade level
                    </option>

                    {Array.from({ length: 12 }, (_, index) => (
                      <option key={index + 1} value={`Grade${index + 1}`}>
                        Grade {index + 1}
                      </option>
                    ))}
                  </select>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <div className="space-y-1.5">
                    <div className="relative">
                      <Input
                        type={showPassword ? "text" : "password"}
                        placeholder="Password"
                        autoComplete="new-password"
                        {...field}
                        onChange={(event) => {
                          field.onChange(event);
                          setPassword(event.target.value);
                        }}
                        className="h-10 rounded-[7px_11px_6px_10px] border border-stone-300/90 bg-white/90 pr-11 text-sm text-stone-900 placeholder:text-stone-400 focus-visible:border-teal-600 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-teal-400/35"
                      />

                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        aria-pressed={showPassword}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded text-stone-500 hover:text-stone-800 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>

                    <div className="flex h-1 w-full gap-1 px-0.5">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={`h-full flex-1 rounded-full transition-all duration-300 ${
                            strength >= step
                              ? strengthColors[strength]
                              : "bg-stone-300/80"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="confirmPassword"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <div className="relative">
                    <Input
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Confirm Password"
                      autoComplete="new-password"
                      {...field}
                      className="h-10 rounded-[11px_7px_10px_6px] border border-stone-300/90 bg-white/90 pr-11 text-sm text-stone-900 placeholder:text-stone-400 focus-visible:border-teal-600 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-teal-400/35"
                    />

                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword(!showConfirmPassword)
                      }
                      aria-label={
                        showConfirmPassword
                          ? "Hide password"
                          : "Show password"
                      }
                      aria-pressed={showConfirmPassword}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded text-stone-500 hover:text-stone-800 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button
            type="submit"
            disabled={isPending}
            className="mt-2 h-11 w-full rounded-[8px_12px_7px_11px] border border-teal-900/20 bg-[#1B6B5E] font-bold text-white shadow-[2px_3px_0_rgba(19,78,74,0.35)] transition-all hover:-translate-y-0.5 hover:bg-[#15584D] active:translate-y-0"
          >
            {isPending ? (
              <span className="flex items-center gap-2">
                <Loader className="h-4 w-4 animate-spin" />
                Creating Account...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <UserPlus className="h-4 w-4" />
                Create Account
              </span>
            )}
          </Button>
        </form>
      </Form>

      <div className="mt-6 border-t border-dashed border-stone-400/35 pt-5">
        <p className="text-center text-sm text-stone-700">
          Already have an account?{" "}
          <button
            type="button"
            onClick={() => onSwitchToSignin?.()}
            className="font-extrabold text-stone-950 underline decoration-teal-500 decoration-2 underline-offset-4 transition-colors hover:text-[#1B6B5E]"
          >
            Sign in instead
          </button>
        </p>
      </div>
    </div>
  );
}