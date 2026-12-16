
import prisma from "@/lib/prisma";
import { getSocialPostText } from "@/lib/social/rich-text";
import { publicSocialPostWhere } from "@/lib/social/access";

export async function getPublicSocialPostMetadata(postId: string) {
  if (!postId?.trim()) return null;

  const post = await prisma.socialPost.findFirst({
    where: {
      AND: [
        publicSocialPostWhere,
        { id: postId },
      ],
    },
    select: {
      id: true,
      content: true,
      author: {
        select: {
          name: true,
          socialProfile: {
            select: {
              displayName: true,
                },
              },
            },
          },
      media: {
        where: {
          media: {
            is: {
              purpose: "SOCIAL_POST",
              status: "ATTACHED",
              type: "IMAGE",
            },
          },
        },
        orderBy: {
          position: "asc",
        },
        take: 1,
        select: {
          media: {
            select: {
              id: true,
              storageKey: true,
              mimeType: true,
            },
          },
        },
      },
    },
  });

  if (!post) return null;

  const authorName =
    post.author.socialProfile?.displayName ||
    post.author.name ||
    "Justdy member";

  const text = getSocialPostText(post.content ?? "")
    .replace(/\s+/g, " ")
    .trim();

  const description = text
    ? text.slice(0, 200)
    : `See what ${authorName} shared with the Justdy learning community.`;

  return {
    id: post.id,
    authorName,
    title: `${authorName} on Justdy`,
    description,
    image: post.media[0]?.media ?? null,
  };
}
