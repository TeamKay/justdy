import "server-only";

import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";

/**
 * Requires a currently active, email-verified platform administrator.
 *
 * Authorization is checked against the database rather than relying
 * solely on role information stored in the session.
 */
export async function requireSocialModerator() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    throw new Error("Please sign in again.");
  }

  const administrator = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      role: true,
      status: true,
      emailVerified: true,
    },
  });

  if (
    !administrator ||
    administrator.role !== "ADMIN" ||
    administrator.status !== "Active" ||
    !administrator.emailVerified
  ) {
    throw new Error("Verified administrator access is required.");
  }

  return administrator;
}
