
import { redirect } from "next/navigation";
import { getSocialModerationQueue } from "@/app/actions/social-moderation";
import { requireSocialModerator } from "@/lib/social/admin-authorization";
import SocialModerationClient from "./SocialModerationClient";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{ status?: string }>;
};

export default async function SocialModerationPage({
  searchParams,
}: PageProps) {
  // Check authorization separately so signed-in non-admin users are not
  // incorrectly redirected to the sign-in page.
  try {
    await requireSocialModerator();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Authorization failed.";

    if (message === "Please sign in again.") {
      redirect("/auth?mode=signin");
    }

    redirect("/dashboard");
  }

  const params = await searchParams;
  const requestedStatus = params.status ?? "OPEN";

  const result = await getSocialModerationQueue(requestedStatus);

  if (!result.success) {
    redirect("/dashboard");
  }

  return (
    <SocialModerationClient
      initialItems={result.items}
      initialStatus={result.status}
    />
  );
}
