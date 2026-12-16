
"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import LogoImg from "@/public/images/logo.png";

const footerGroups = [
  {
    title: "Learning",
    links: [
      { label: "Find a tutor", href: "/tutors" },
      { label: "Request tutoring", href: "/tutoring" },
      { label: "Free lesson videos", href: "/videos" },
    ],
  },
  {
    title: "Community",
    links: [
      { label: "Learning Community", href: "/" },
      { label: "Questions", href: "/questions" },
      { label: "Communities", href: "/communities" },
    ],
  },
  {
    title: "For educators",
    links: [
      { label: "Become a tutor", href: "/tutor/register" },
    ],
  },
];

export default function ExploreFooter() {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError(false);
    setSubmitting(true);

    try {
      const response = await fetch("/api/marketing/newsletter", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          marketingConsent: consent,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to complete your subscription.",
        );
      }

      setMessage(result.message);
      setEmail("");
      setConsent(false);
    } catch (err) {
      setError(true);
      setMessage(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <footer className="border-t border-neutral-200 bg-white">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr_1.5fr]">
          {/* Brand */}
          <div>
            <Link
              href="/"
              aria-label="Justdy Learning Community"
              className="inline-flex items-center gap-2"
            >
              <Image
                src={LogoImg}
                alt="Justdy logo"
                width={40}
                height={40}
                className="h-9 w-9 object-contain"
              />
              <span className="text-xl font-bold tracking-tight text-[#302044]">
                Justdy
              </span>
            </Link>

            <p className="mt-4 max-w-xs text-sm leading-7 text-neutral-600">
              Discover learning opportunities, connect with educators
              and grow together through the Justdy learning community.
            </p>
          </div>

          {/* Navigation groups */}
          {footerGroups.map((group) => (
            <div key={group.title}>
              <h2 className="text-sm font-bold text-[#302044]">
                {group.title}
              </h2>

              <ul className="mt-4 space-y-3">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-sm text-neutral-600 transition hover:text-[#858a20]"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* Newsletter */}
          <div>
            <h2 className="text-sm font-bold text-[#302044]">
              Stay connected
            </h2>

            <p className="mt-3 text-sm leading-6 text-neutral-600">
              Receive educational updates and learning news from Justdy.
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <label htmlFor="explore-newsletter-email" className="sr-only">
                Email address
              </label>

              <input
                id="explore-newsletter-email"
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Your email address"
                autoComplete="email"
                className="h-11 w-full rounded-lg border border-neutral-300 px-3 text-sm text-neutral-800 outline-none focus:border-[#858a20] focus:ring-1 focus:ring-[#858a20]"
              />

              <label className="flex items-start gap-2 text-xs leading-5 text-neutral-600">
                <input
                  type="checkbox"
                  required
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-[#858a20]"
                />
                <span>
                  I agree to receive educational updates, news and
                  promotional emails. I can unsubscribe at any time.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="h-11 w-full rounded-lg bg-[#858a20] px-4 text-sm font-semibold text-white transition hover:bg-[#70751a] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Subscribe"}
              </button>

              {message && (
                <p
                  role="status"
                  aria-live="polite"
                  className={`text-xs leading-5 ${
                    error ? "text-red-600" : "text-green-700"
                  }`}
                >
                  {message}
                </p>
              )}
            </form>
          </div>
        </div>

        <div className="mt-12 border-t border-neutral-200 pt-6">
          <div className="flex flex-col gap-3 text-sm text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {new Date().getFullYear()} Justdy. All rights reserved.
            </p>

            <Link
              href="/"
              className="font-medium text-[#858a20] transition hover:text-[#70751a]"
            >
              Visit the Learning Community
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
