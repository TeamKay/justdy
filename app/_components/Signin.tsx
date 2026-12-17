"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader, StickyNote } from "lucide-react";
import { toast } from "sonner";
import Cookies from "js-cookie";

import { authClient } from "@/lib/auth-client";
import { loginSchema } from "@/lib/zodSchemas";
import { User } from "@/lib/auth";

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@/app/_components/ui/form";
import { Input } from "@/app/_components/ui/input";
import { Button } from "@/app/_components/ui/button";

interface SigninPageProps {
  onSwitchToSignup?: () => void;
  redirectTo?: string;
}

export function SigninPage({
  onSwitchToSignup,
  redirectTo,
}: SigninPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [isPending] = useTransition();
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const rawCallbackUrl = searchParams.get("callbackUrl");

  const callbackUrl =
    rawCallbackUrl &&
    rawCallbackUrl.startsWith("/") &&
    !rawCallbackUrl.startsWith("//")
      ? rawCallbackUrl
      : null;

  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  async function signInWithEmail(values: z.infer<typeof loginSchema>) {
    setLoading(true);
    setLoginError(null);

    try {
      const { data, error } = await authClient.signIn.email(
        {
          email: values.email.trim(),
          password: values.password,
          rememberMe: true,
        },
        {
          onError: (ctx) => {
            const status = ctx.error?.status;
            const code = ctx.error?.code;
            const message = ctx.error?.message;

            if (status === 403) {
              setLoginError(
                "Please verify your email address before signing in.",
              );
              return;
            }

            if (
              code === "INVALID_EMAIL_OR_PASSWORD" ||
              code === "INVALID_PASSWORD"
            ) {
              setLoginError("Invalid email or password.");
              return;
            }

            if (message) {
              setLoginError(message);
              return;
            }

            setLoginError("Invalid email or password.");
          },
        },
      );

      if (error) {
        const errorMessage =
          error.message ||
          (error as { code?: string }).code ||
          (error as { statusText?: string }).statusText ||
          "Invalid email or password.";

        setLoginError(
          errorMessage === "INVALID_EMAIL_OR_PASSWORD"
            ? "Invalid email or password."
            : errorMessage,
        );
        return;
      }

      if (!data?.user) {
        setLoginError("Login could not be completed. Please try again.");
        return;
      }

      const { data: session, error: sessionError } =
        await authClient.getSession({
          query: {
            disableCookieCache: true,
          },
        });

      if (sessionError) {
        setLoginError(
          sessionError.message ||
            "Login succeeded, but your session could not be verified. Please try again.",
        );
        return;
      }

      if (!session?.user) {
        setLoginError(
          "Login succeeded, but your session was not saved. Please try again.",
        );
        return;
      }

      const normalizedRole = String(
        (session.user as User).role ?? (data.user as User).role ?? "LEARNER",
      )
        .trim()
        .toUpperCase();

      const role = ["ADMIN", "TUTOR", "LEARNER"].includes(normalizedRole)
        ? normalizedRole
        : "LEARNER";

      Cookies.set("role", role, {
        expires: 7,
        path: "/",
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      });

      window.dispatchEvent(new Event("justdy:auth-state-changed"));

      toast.success("Successfully logged in!");

      const workspaceCallback =
        role === "ADMIN"
          ? callbackUrl?.startsWith("/admin")
            ? callbackUrl
            : null
          : callbackUrl &&
              (callbackUrl.startsWith("/dashboard") ||
                callbackUrl === "/tutor" ||
                callbackUrl.startsWith("/tutor?") ||
                callbackUrl === "/tutoring" ||
                callbackUrl.startsWith("/tutoring/") ||
                callbackUrl === "/learner" ||
                callbackUrl.startsWith("/learner/"))
            ? callbackUrl
            : null;

      const safeRedirectTo =
        redirectTo &&
        redirectTo.startsWith("/") &&
        !redirectTo.startsWith("//")
          ? redirectTo
          : null;

      const destination =
        safeRedirectTo ??
        workspaceCallback ??
        (role === "ADMIN" ? "/" : "/");

      router.replace(destination);
      router.refresh();
    } catch (err) {
      let message = "Something went wrong during login. Please try again.";

      if (err instanceof Error) {
        message = err.message || message;
      } else if (typeof err === "string") {
        message = err;
      } else if (err && typeof err === "object") {
        const errorObject = err as {
          message?: string;
          code?: string;
          statusText?: string;
        };

        message =
          errorObject.message ||
          errorObject.statusText ||
          errorObject.code ||
          message;
      }

      setLoginError(message);
    } finally {
      setLoading(false);
    }
  }

  const isSubmitting = loading || isPending;

  return (
    <div className="w-full text-stone-900">
      <div className="mb-6 text-center">
        

        <h2 className="text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl">
          Welcome back
        </h2>

        <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
          Log in to continue your learning journey.
        </p>
      </div>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(signInWithEmail)}
          className="space-y-4"
        >
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem className="space-y-1.5">
                <FormControl>
                  <Input
                    type="email"
                    autoComplete="email"
                    placeholder="Enter your email"
                    {...field}
                    onChange={(e) => {
                      field.onChange(e);
                      setLoginError(null);
                    }}
                    className="h-11 rounded-[6px_11px_7px_10px] border border-stone-300/90 bg-white/90 text-stone-900 shadow-[inset_0_1px_2px_rgba(0,0,0,0.05)] placeholder:text-stone-400 focus-visible:border-amber-600 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-amber-400/35"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem className="space-y-1.5">
                <FormControl>
                  <Input
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    {...field}
                    onChange={(e) => {
                      field.onChange(e);
                      setLoginError(null);
                    }}
                    className="h-11 rounded-[10px_6px_11px_7px] border border-stone-300/90 bg-white/90 text-stone-900 shadow-[inset_0_1px_2px_rgba(0,0,0,0.05)] placeholder:text-stone-400 focus-visible:border-amber-600 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-amber-400/35"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {loginError && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-[6px_10px_6px_10px] border border-red-500/35 bg-red-100/90 px-3.5 py-2.5 text-sm font-medium text-red-700"
            >
              {loginError}
            </div>
          )}

          <Button
            type="submit"
            disabled={isSubmitting}
            className="mt-2 h-11 w-full rounded-[7px_12px_8px_11px] border border-stone-900/20 bg-[#8c9112] font-bold text-white shadow-[2px_3px_0_rgba(28,25,23,0.35)] transition-all hover:-translate-y-0.5 hover:bg-[#787a2c] active:translate-y-0"
          >
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <Loader className="h-4 w-4 animate-spin" />
                Processing...
              </span>
            ) : (
              "Continue"
            )}
          </Button>
        </form>
      </Form>

      <div className="mt-6 border-t border-dashed border-stone-400/35 pt-5">
        <p className="text-center text-sm text-stone-700">
          Don&apos;t have an account?{" "}
          <button
            type="button"
            onClick={() => {
              setLoginError(null);
              onSwitchToSignup?.();
            }}
            className="font-extrabold text-stone-950 underline decoration-amber-500 decoration-2 underline-offset-4 transition-colors hover:text-[#6e720b]"
          >
            Sign up instead
          </button>
        </p>

        <p className="mt-4 text-[11px] leading-relaxed text-stone-500">
          This site is protected by reCAPTCHA Enterprise and the Google{" "}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-stone-700 underline underline-offset-2"
          >
            Privacy Policy
          </a>{" "}
          and{" "}
          <a
            href="https://policies.google.com/terms"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-stone-700 underline underline-offset-2"
          >
            Terms of Service
          </a>{" "}
          apply.
        </p>
      </div>
    </div>
  );
}