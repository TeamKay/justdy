
"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Save, UserRound, X } from "lucide-react";
import { toast } from "sonner";

import { updateSocialProfile } from "@/app/actions/social-profile";
import { uploadFileToStorage } from "@/lib/storage/client-upload";

type Props = {
  username: string;
  displayName: string;
  bio: string;
  imageUrl: string;
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

export default function ProfileSettings({
  username,
  displayName: initialDisplayName,
  bio: initialBio,
  imageUrl,
}: Props) {
  const router = useRouter();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [bio, setBio] = useState(initialBio);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Revoke the current temporary preview URL when this component unmounts.
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  function clearImageSelection() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }

    setPreviewUrl(null);
    setSelectedImage(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleImageChange(file?: File) {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file.");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      toast.error("Your profile picture must be 5 MB or smaller.");
      return;
    }

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }

    const nextPreviewUrl = URL.createObjectURL(file);

    previewUrlRef.current = nextPreviewUrl;
    setPreviewUrl(nextPreviewUrl);
    setSelectedImage(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    const cleanName = displayName.trim();
    const cleanBio = bio.trim();

    if (!cleanName) {
      toast.error("Your display name is required.");
      return;
    }

    if (cleanName.length > 50) {
      toast.error("Your display name cannot exceed 50 characters.");
      return;
    }

    if (cleanBio.length > 300) {
      toast.error("Your bio cannot exceed 300 characters.");
      return;
    }

    setSaving(true);
    setUploadProgress(0);

    try {
      // Save the social profile information using the authenticated action.
      const profileResult = await updateSocialProfile({
        displayName: cleanName,
        bio: cleanBio,
      });

      if (!profileResult.success) {
        throw new Error(profileResult.error);
      }

      // Upload and attach a new profile picture when one was selected.
      if (selectedImage) {
        const uploadResult = await uploadFileToStorage({
          file: selectedImage,
          purpose: "PROFILE_IMAGE",
          onProgress: setUploadProgress,
        });

        const attachResponse = await fetch(
          "/api/storage/profile-image/attach",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              imageMediaId: uploadResult.id,
            }),
          },
        );

        const attachData = await attachResponse.json().catch(() => null);

        if (!attachResponse.ok) {
          throw new Error(
            attachData?.error ||
              "Your profile details were saved, but your profile picture could not be updated.",
          );
        }
      }

      clearImageSelection();

      toast.success("Your profile has been updated.");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to save your profile. Please try again.",
      );
    } finally {
      setSaving(false);
      setUploadProgress(0);
    }
  }

  const currentImage = previewUrl || imageUrl || null;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-5 sm:px-7">
        <h2 className="text-lg font-bold text-slate-950">
          Edit your profile
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Update the information people see when they visit your community
          profile.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 p-5 sm:p-7">
        {/* Profile picture */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative size-24 shrink-0">
            <div className="flex size-24 items-center justify-center overflow-hidden rounded-full border-4 border-slate-100 bg-slate-100 text-2xl font-bold text-slate-500">
              {currentImage ? (
                <Image
                  src={currentImage}
                  alt="Profile picture preview"
                  width={96}
                  height={96}
                  unoptimized
                  className="size-full object-cover"
                />
              ) : (
                <UserRound className="size-10" />
              )}
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={saving}
              aria-label="Change profile picture"
              className="absolute bottom-0 right-0 flex size-9 items-center justify-center rounded-full border-2 border-white bg-[#147D72] text-white shadow-md transition hover:bg-[#10685F] disabled:opacity-50"
            >
              <Camera className="size-4" />
            </button>
          </div>

          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">
              Profile picture
            </p>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              Choose a clear image. Supported image formats up to 5 MB.
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={saving}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Choose photo
              </button>

              {selectedImage && (
                <button
                  type="button"
                  onClick={clearImageSelection}
                  disabled={saving}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                >
                  <X className="size-3.5" />
                  Remove selection
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              disabled={saving}
              onChange={(event) => {
                handleImageChange(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </div>
        </div>

        {/* Display name */}
        <div className="space-y-2">
          <label
            htmlFor="profile-display-name"
            className="text-sm font-semibold text-slate-800"
          >
            Display name
          </label>

          <input
            id="profile-display-name"
            type="text"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            maxLength={50}
            required
            disabled={saving}
            placeholder="Your name"
            className="h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#3987FF] focus:ring-2 focus:ring-[#3987FF]/15 disabled:bg-slate-50"
          />

          <p className="text-right text-xs text-slate-400">
            {displayName.length}/50
          </p>
        </div>

        {/* Bio */}
        <div className="space-y-2">
          <label
            htmlFor="profile-bio"
            className="text-sm font-semibold text-slate-800"
          >
            Bio
          </label>

          <textarea
            id="profile-bio"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            maxLength={300}
            rows={4}
            disabled={saving}
            placeholder="Tell the community a little about yourself, your interests and what you are learning."
            className="w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm leading-6 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#3987FF] focus:ring-2 focus:ring-[#3987FF]/15 disabled:bg-slate-50"
          />

          <p className="text-right text-xs text-slate-400">
            {bio.length}/300
          </p>
        </div>

        {/* Username */}
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Community username</p>

          <p className="mt-1 text-sm font-semibold text-slate-800">
            @{username}
          </p>

          <p className="mt-1 text-xs text-slate-400">
            Username changes are not available in this editor.
          </p>
        </div>

        {/* Upload progress */}
        {saving && selectedImage && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Uploading profile picture</span>
              <span>{uploadProgress}%</span>
            </div>

            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#147D72] transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => router.back()}
            disabled={saving}
            className="h-11 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#147D72] px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-[#10685F] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="size-4" />
                Save profile
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
