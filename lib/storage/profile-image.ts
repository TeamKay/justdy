import { Prisma } from "@/lib/generated/prisma/client";

export class InvalidProfileImageError extends Error {
  constructor() {
    super("The uploaded profile image could not be verified.");
    this.name = "InvalidProfileImageError";
  }
}

export async function attachProfileImage(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    mediaId: string;
  },
): Promise<string> {
  const { userId, mediaId } = input;

  const media = await tx.uploadedMedia.findFirst({
    where: {
      id: mediaId,
      uploaderId: userId,
      purpose: "PROFILE_IMAGE",
      type: "IMAGE",
      status: "UPLOADED",
    },
    select: {
      id: true,
    },
  });

  if (!media) {
    throw new InvalidProfileImageError();
  }

  const imageUrl = `/api/storage/profile-image/${userId}`;

  // Retire previous profile images. This and the replacement attachment
  // happen in the same transaction, so a failed replacement changes nothing.
  await tx.uploadedMedia.updateMany({
    where: {
      uploaderId: userId,
      purpose: "PROFILE_IMAGE",
      type: "IMAGE",
      status: "ATTACHED",
      id: { not: media.id },
    },
    data: {
      status: "DELETING",
    },
  });

  await tx.uploadedMedia.update({
    where: {
      id: media.id,
    },
    data: {
      status: "ATTACHED",
    },
  });

  await tx.user.update({
    where: {
      id: userId,
    },
    data: {
      imageUrl,
    },
  });

  return imageUrl;
}
