
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  GraduationCap,
  Users,
  Video,
} from "lucide-react";
import ExploreFooter from "@/app/_components/community/ExploreFooter";
import ExploreCommunitySearch from "@/app/_components/community/ExploreCommunitySearch";
import LatestVideosSection from "@/app/_components/LatestVideosSection";
import { getYoutubeVideos } from "@/lib/youtube";
import CommunityDiscovery from "@/app/_components/community/CommunityDiscovery";

export const metadata = {
  title: "Explore Learning | Justdy",
  description:
    "Discover tutors, personalised learning support and free educational videos on Justdy.",
};

export const dynamic = "force-dynamic";

type ExplorePageProps = {
  searchParams: Promise<{
    q?: string | string[];
  }>;
};

export default async function ExplorePage({
  searchParams,
}: ExplorePageProps) {
  const [params, mathVideos, techVideos] = await Promise.all([
    searchParams,
    getYoutubeVideos("math"),
    getYoutubeVideos("tech"),
  ]);

  const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = (rawQuery ?? "").trim().slice(0, 100);

  const latestVideos = Array.from(
    new Map(
      [...mathVideos, ...techVideos]
        .sort(
          (a, b) =>
            Date.parse(b.publishedAt ?? "") -
            Date.parse(a.publishedAt ?? ""),
        )
        .map((video) => [video.id, video]),
    ).values(),
  ).slice(0, 3);

  const services = [
    {
      title: "Find a tutor",
      description:
        "Explore the Justdy tutor directory and discover educators with different subject specialisations and teaching experience.",
      href: "/tutors",
      linkLabel: "Explore tutors",
      icon: Users,
    },
    {
      title: "Personalised tutoring",
      description:
        "Tell us about your learning needs. Our team will review your enquiry and contact you to discuss a suitable tutoring plan.",
      href: "/tutoring",
      linkLabel: "Request tutoring",
      icon: GraduationCap,
    },
    {
      title: "Free lesson videos",
      description:
        "Explore educational videos covering mathematics, technology and other learning topics.",
      href: "/videos",
      linkLabel: "Watch free lessons",
      icon: Video,
    },
  ];

  return (
    <main className="min-h-screen bg-[#fafaf8] text-neutral-900">
      {/* Explore hero */}
      <section className="relative overflow-hidden border-b border-neutral-200 bg-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-2 lg:px-10 lg:py-24">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#f0f1dc] px-4 py-2 text-sm font-semibold text-[#74791b]">
              <BookOpen size={16} />
              Discover learning with Justdy
            </span>

            <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Explore new ways to{" "}
              <span className="text-[#858a20]">learn and grow.</span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-8 text-neutral-600 sm:text-lg">
              Find learning support, discover educators and access
              educational videos. Explore the services and learning
              opportunities available through Justdy.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/tutors"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#858a20] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#70751a]"
              >
                Find a tutor
                <ArrowRight size={17} />
              </Link>

              <Link
                href="/videos"
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-neutral-300 bg-white px-6 py-3 text-sm font-semibold text-neutral-800 transition hover:bg-neutral-50"
              >
                Explore free lessons
              </Link>
            </div>
          </div>

          <div className="relative">
            <div className="rounded-3xl bg-[#eff0df] p-6 sm:p-9">
              <div className="rounded-2xl bg-white p-6 shadow-sm sm:p-8">
                <div className="flex items-center gap-3">
                  <div className="flex size-12 items-center justify-center rounded-xl bg-[#f0f1dc] text-[#858a20]">
                    <GraduationCap size={25} />
                  </div>
                  <div>
                    <p className="font-semibold">Your learning journey</p>
                    <p className="text-sm text-neutral-500">
                      Discover opportunities at your pace
                    </p>
                  </div>
                </div>

                <div className="mt-7 space-y-4">
                  {[
                    {
                      number: "01",
                      title: "Discover",
                      description: "Explore tutors and learning materials.",
                    },
                    {
                      number: "02",
                      title: "Connect",
                      description: "Find the learning support you need.",
                    },
                    {
                      number: "03",
                      title: "Grow",
                      description: "Keep learning and building confidence.",
                    },
                  ].map((item) => (
                    <div
                      key={item.number}
                      className="flex items-start gap-4 rounded-xl border border-neutral-100 p-4"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#f0f1dc] text-sm font-bold text-[#858a20]">
                        {item.number}
                      </span>
                      <div>
                        <h2 className="font-semibold">{item.title}</h2>
                        <p className="mt-1 text-sm leading-6 text-neutral-500">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Community search */}
      <section className="mx-auto max-w-7xl px-5 pt-12 sm:px-8 lg:px-10">
       <ExploreCommunitySearch
          key={query}
          initialQuery={query}
        />
      </section>

      {/* Community discovery */}
        <section className="mx-auto max-w-7xl px-5 pt-8 sm:px-8 lg:px-10">
          <CommunityDiscovery />
        </section>

      {/* Services */}
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-10 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-wider text-[#858a20]">
            Learning opportunities
          </p>

          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            What would you like to explore?
          </h2>

          <p className="mt-4 leading-7 text-neutral-600">
            Whether you need personal learning support or want to study
            independently, start with an option that suits your goals.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {services.map((service) => {
            const Icon = service.icon;

            return (
              <article
                key={service.title}
                className="flex flex-col rounded-2xl border border-neutral-200 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <div className="flex size-12 items-center justify-center rounded-xl bg-[#f0f1dc] text-[#858a20]">
                  <Icon size={24} />
                </div>

                <h3 className="mt-6 text-xl font-bold">
                  {service.title}
                </h3>

                <p className="mt-3 flex-1 text-sm leading-7 text-neutral-600">
                  {service.description}
                </p>

                <Link
                  href={service.href}
                  className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-[#777c1d] hover:text-[#555a12]"
                >
                  {service.linkLabel}
                  <ArrowRight size={16} />
                </Link>
              </article>
            );
          })}
        </div>
      </section>

      {/* Latest videos */}
      <section className="border-y border-neutral-200 bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <LatestVideosSection videos={latestVideos} />
        </div>
      </section>

      {/* Tutor invitation */}
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-10 lg:py-20">
        <div className="rounded-3xl bg-[#25291f] px-7 py-12 text-white sm:px-12 sm:py-14">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold uppercase tracking-wider text-[#d4d89a]">
              For educators
            </p>

            <h2 className="mt-4 text-3xl font-bold sm:text-4xl">
              Share your knowledge. Make a difference.
            </h2>

            <p className="mt-4 max-w-2xl leading-7 text-neutral-300">
              Are you an educator interested in teaching with Justdy?
              Explore the tutor application process and opportunities to
              support learners.
            </p>

            <Link
              href="/tutor/register"
              className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-100"
            >
              Become a tutor
              <ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </section>

      <ExploreFooter />
    </main>
  );
}
