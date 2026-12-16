import { z } from "zod";
import { getSocialPostText } from "@/lib/social/rich-text";

export const socialUsernameSchema = z.string().trim().min(3, "Username must contain at least 3 characters").max(24, "Username cannot exceed 24 characters").transform((value) => value.toLowerCase()).pipe(z.string().regex(/^[a-z0-9_]+$/, "Use only lowercase letters, numbers, and underscores"));
export const createSocialProfileSchema = z.object({ username: socialUsernameSchema });
export const updateSocialProfileSchema = z.object({
  displayName: z.string().trim().min(1, "Display name is required.").max(50, "Display name cannot exceed 50 characters."),
  bio: z.string().trim().max(300, "Bio cannot exceed 300 characters."),
});
export type UpdateSocialProfileInput = z.infer<typeof updateSocialProfileSchema>;
export type CreateSocialProfileInput = z.infer<typeof createSocialProfileSchema>;

const socialPostContentSchema = z.string().trim().max(100_000, "Post content is too large.").refine((content) => getSocialPostText(content).length <= 3000, "Your post cannot exceed 3,000 characters.").default("");
function hasSocialPostContent(content: string): boolean { return getSocialPostText(content).trim().length > 0; }
export const socialPostLayoutSchema = z.enum(["IMAGE_LEFT", "TEXT_LEFT", "IMAGE_TOP", "TEXT_TOP"]);
export type SocialPostLayout = z.infer<typeof socialPostLayoutSchema>;


export const socialQuestionCategories = [
  "MATHEMATICS",
  "SCIENCE",
  "ENGLISH",
  "COMPUTING",
  "BUSINESS",
  "GENERAL_KNOWLEDGE",
  "GENERAL",
] as const;

export const MAX_SOCIAL_ANSWER_IMAGES = 4;
export const MAX_SOCIAL_ANSWER_IMAGE_SIZE = 10 * 1024 * 1024;

export const SOCIAL_ANSWER_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

export const socialAnswerMediaIdsSchema = z
  .array(z.string().trim().min(1).max(100))
  .max(
    MAX_SOCIAL_ANSWER_IMAGES,
    `You can attach up to ${MAX_SOCIAL_ANSWER_IMAGES} images to an answer.`,
  )
  .default([])
  .refine(
    (ids) => new Set(ids).size === ids.length,
    "An image cannot be attached more than once.",
  );

export const socialAnswerInputSchema = z.object({
  questionId: z.string().trim().min(1).max(100),
  content: z
    .string()
    .trim()
    .min(1, "Write an answer before submitting.")
    .max(5000, "Answers cannot exceed 5,000 characters."),
  mediaIds: socialAnswerMediaIdsSchema,
});

export const updateSocialAnswerInputSchema = z.object({
  answerId: z.string().trim().min(1).max(100),
  content: z
    .string()
    .trim()
    .min(1, "Write an answer before submitting.")
    .max(5000, "Answers cannot exceed 5,000 characters."),
  mediaIds: z
  .array(z.string().min(1))
  .max(MAX_SOCIAL_ANSWER_IMAGES, "You can attach up to 4 images.")
  .refine(
    (ids) => new Set(ids).size === ids.length,
    "An image cannot be attached more than once.",
  )
  .optional(),
});

export const createSocialPostSchema = z.object({
  content: socialPostContentSchema,
  mediaIds: z
    .array(z.string().min(1))
    .max(6, "You can attach up to 6 media files.")
    .default([]),
  visibility: z
    .enum(["PUBLIC", "FOLLOWERS", "ONLY_ME"])
    .default("FOLLOWERS"),
  layout: socialPostLayoutSchema.default("TEXT_TOP"),
  postType: z.enum(["GENERAL", "QUESTION"]).default("GENERAL"),
  category: z
    .enum(socialQuestionCategories)
    .default("GENERAL"),
})
  .refine(
    (data) =>
      data.postType !== "QUESTION" ||
      hasSocialPostContent(data.content),
    "Write your question before publishing.",
  )
  .refine(
    (data) =>
      data.postType === "QUESTION" ||
      hasSocialPostContent(data.content) ||
      data.mediaIds.length > 0,
    "Write something or attach at least one photo or video.",
  )
  .refine(
    (data) =>
      new Set(data.mediaIds).size === data.mediaIds.length,
    "A media file cannot be attached more than once.",
  );

export type CreateSocialPostInput = z.infer<
  typeof createSocialPostSchema
>;


export const createSocialCommentSchema = z.object({
  postId: z.string().min(1).max(100),
  parentId: z.string().min(1).max(100).optional(),
  content: z
    .string()
    .trim()
    .min(1, "Write a comment before submitting.")
    .max(1000, "Comments cannot exceed 1,000 characters."),
});
export type CreateSocialCommentInput = z.infer<typeof createSocialCommentSchema>;

export const updateSocialPostSchema = z.object({
  postId: z.string().min(1).max(100),
  content: socialPostContentSchema,
  mediaIds: z.array(z.string().min(1)).max(6, "You can attach up to 6 media files.").default([]),
  visibility: z.enum(["PUBLIC", "FOLLOWERS", "ONLY_ME"]).default("PUBLIC"),
  layout: socialPostLayoutSchema.default("TEXT_TOP"),
}).refine((data) => hasSocialPostContent(data.content) || data.mediaIds.length > 0, "Write something or attach at least one photo or video.").refine((data) => new Set(data.mediaIds).size === data.mediaIds.length, "A media file cannot be attached more than once.");
export type UpdateSocialPostInput = z.infer<typeof updateSocialPostSchema>;
export const createSocialFollowSchema = z.object({ username: socialUsernameSchema });
export const respondSocialFollowSchema = z.object({ followId: z.string().min(1).max(100), decision: z.enum(["ACCEPT", "REJECT"]) });
export type CreateSocialFollowInput = z.infer<typeof createSocialFollowSchema>;

// Add this Story-specific schema beside the existing social post schemas
// in lib/social/validation.ts.
export const createSocialStorySchema = z.object({
  mediaId: z.string().trim().min(1, "Choose a photo or video.").max(100),
  caption: z
    .string()
    .trim()
    .max(500, "Story captions cannot exceed 500 characters.")
    .optional()
    .transform((value) => value || undefined),
  visibility: z.enum(["PUBLIC", "FOLLOWERS", "ONLY_ME"]).default("FOLLOWERS"),
});

export type CreateSocialStoryInput = z.infer<typeof createSocialStorySchema>;

export const socialStoryIdSchema = z.object({
  storyId: z.string().trim().min(1).max(100),
});
