import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const { default: prisma } = await import("./lib/prisma");

  try {
    const [postGroups, profileGroups, recentPosts] =
      await Promise.all([
        prisma.socialPost.groupBy({
          by: ["status", "visibility"],
          _count: { _all: true },
        }),

        prisma.socialProfile.groupBy({
          by: ["status", "isPrivate"],
          _count: { _all: true },
        }),

        prisma.socialPost.findMany({
          take: 20,
          orderBy: { createdAt: "desc" },
          select: {
            status: true,
            visibility: true,
            publishedAt: true,
            author: {
              select: {
                status: true,
                socialProfile: {
                  select: {
                    status: true,
                    isPrivate: true,
                  },
                },
              },
            },
          },
        }),
      ]);

    console.log("\nPOST STATUS AND VISIBILITY");
    console.table(
      postGroups.map((item) => ({
        status: item.status,
        visibility: item.visibility,
        count: item._count._all,
      }))
    );

    console.log("\nSOCIAL PROFILE SETTINGS");
    console.table(
      profileGroups.map((item) => ({
        status: item.status,
        isPrivate: item.isPrivate,
        count: item._count._all,
      }))
    );

    console.log("\nRECENT POSTS — AUTHOR AND VISIBILITY");
    console.table(
      recentPosts.map((post) => ({
        postStatus: post.status,
        visibility: post.visibility,
        published: Boolean(post.publishedAt),
        authorStatus: post.author.status,
        profileStatus: post.author.socialProfile?.status ?? "MISSING",
        profilePrivate:
          post.author.socialProfile?.isPrivate ?? "MISSING",
      }))
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Social feed audit failed:", error);
  process.exitCode = 1;
});
