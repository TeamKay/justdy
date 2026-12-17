-- Enforce the public-profile policy for existing profiles.
UPDATE "social_profile"
SET "isPrivate" = false
WHERE "isPrivate" = true;

-- Ensure all future profiles default to public.
ALTER TABLE "social_profile"
ALTER COLUMN "isPrivate" SET DEFAULT false;