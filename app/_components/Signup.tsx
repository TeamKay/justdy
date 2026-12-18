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
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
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
          toast.info(res.verificationEmailSent
            ? "Verification email requested. Check your inbox."
            : "Account exists but verification email could not be requested. Use the resend option.");
          router.push(`/verify-request?email=${encodeURIComponent(values.email.trim().toLowerCase())}`);
          return;
        }
        if (res.type === "created") {
          toast.success(res.verificationEmailSent
            ? "Account created. Verification email requested."
            : "Account created, but the verification email could not be requested. You can resend it.");
          router.push(`/verify-request?email=${encodeURIComponent(values.email.trim().toLowerCase())}`);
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
  const strengthColors = ["bg-zinc-700", "bg-red-500", "bg-orange-500", "bg-amber-400", "bg-emerald-500"];

  const inputClass = "h-12 rounded-xl border border-zinc-700 bg-zinc-900 text-white placeholder:text-zinc-500 focus-visible:border-[#FE2C55] focus-visible:ring-2 focus-visible:ring-[#FE2C55]/25";

  return (
    <div className="w-full text-white">
      <div className="mb-7 text-center">
        <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Create your account</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">Join Justdy and learn together.</p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField control={form.control} name="name" render={({ field }) => (
            <FormItem>
              <FormControl>
                <Input placeholder="Full name" autoComplete="name" {...field} className={inputClass} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="email" render={({ field }) => (
            <FormItem>
              <FormControl>
                <Input type="email" placeholder="Email address" autoComplete="email" {...field} className={inputClass} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="password" render={({ field }) => (
            <FormItem>
              <FormControl>
                <div className="relative">
                  <Input type={showPassword ? "text" : "password"} placeholder="Password (8+ characters)" autoComplete="new-password" {...field}
                    onChange={(e) => { field.onChange(e); setPassword(e.target.value); }}
                    className={`${inputClass} pr-12`} />
                  <button type="button" onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded text-zinc-400 hover:text-white focus:outline-none focus:ring-2 focus:ring-[#FE2C55]/40">
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />
          {password.length > 0 && (
            <div aria-label={`Password strength ${strength} out of 4`} className="space-y-1.5">
              <div className="flex gap-1">
                {strengthColors.slice(1).map((color, i) => (
                  <div key={i} className={`h-1 flex-1 rounded-full ${strength > i ? color : "bg-zinc-800"}`} />
                ))}
              </div>
              <p className="text-xs text-zinc-500">{strength < 2 ? "Try a stronger password" : strength < 4 ? "Good password — add more variety" : "Strong password"}</p>
            </div>
          )}
          <FormField control={form.control} name="confirmPassword" render={({ field }) => (
            <FormItem>
              <FormControl>
                <div className="relative">
                  <Input type={showConfirmPassword ? "text" : "password"} placeholder="Confirm password" autoComplete="new-password" {...field}
                    className={`${inputClass} pr-12`} />
                  <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"} aria-pressed={showConfirmPassword}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded text-zinc-400 hover:text-white focus:outline-none focus:ring-2 focus:ring-[#FE2C55]/40">
                    {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <Button type="submit" disabled={isPending}
            className="mt-2 h-12 w-full rounded-xl bg-[#FE2C55] font-bold text-white shadow-[3px_3px_0_#25F4EE] transition-all hover:bg-[#e9274d] active:translate-y-px active:shadow-none">
            {isPending ? <span className="flex items-center gap-2"><Loader className="h-4 w-4 animate-spin" />Creating account…</span>
              : <span className="flex items-center gap-2"><UserPlus className="h-4 w-4" />Create account</span>}
          </Button>
        </form>
      </Form>

      <div className="mt-7 border-t border-zinc-800 pt-5">
        <p className="text-center text-sm text-zinc-400">Already have an account?{" "}
          <button type="button" onClick={() => onSwitchToSignin?.()}
            className="font-bold text-white underline decoration-[#FE2C55] decoration-2 underline-offset-4 transition-colors hover:text-[#FE2C55]">
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}
