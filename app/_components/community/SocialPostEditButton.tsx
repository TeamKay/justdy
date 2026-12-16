"use client";

import SocialPostComposer from "./SocialPostComposer";

export type SocialPostVisibility = "PUBLIC" | "FOLLOWERS" | "ONLY_ME";
export type SocialPostLayout = "IMAGE_LEFT" | "TEXT_LEFT" | "IMAGE_TOP" | "TEXT_TOP";

export type SocialPostEditMedia = {
  id: string;
  url: string;
  fileName: string;
  mimeType: string;
  type: "IMAGE" | "VIDEO" | "FILE";
  position: number;
};

export type SocialPostEditButtonProps = {
  postId: string;
  content: string | null;
  visibility: SocialPostVisibility;
  layout: SocialPostLayout;
  onClose: () => void;
  media: SocialPostEditMedia[];
};

/**
 * Editing deliberately reuses the full create-post composer so that
 * editing and creating have the same chalkboard UI and authoring tools.
 */
export default function SocialPostEditButton({
  postId,
  content,
  visibility,
  layout,
  media,
  onClose,
}: SocialPostEditButtonProps) {
  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-black/70 p-0 backdrop-blur-sm sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="h-full w-full sm:flex sm:h-auto sm:max-h-[92dvh] sm:max-w-3xl">
        <SocialPostComposer
          canParticipate
          isAuthenticated
          mode="edit"
          postId={postId}
          initialContent={content}
          initialVisibility={visibility}
          initialLayout={layout}
          initialMedia={media}
          onClose={onClose}
        />
      </div>
    </div>
  );
}



// "use client";

// import {
//   useRef,
//   useState,
//   type ChangeEvent,
// } from "react";
// import { useRouter } from "next/navigation";
// import Image from "next/image";
// import {
//   FileText,
//   ImagePlus,
//   Loader2,
//   Save,
//   X,
// } from "lucide-react";
// import {
//   EditorContent,
//   useEditor,
//   type JSONContent,
// } from "@tiptap/react";
// import StarterKit from "@tiptap/starter-kit";
// import TextAlign from "@tiptap/extension-text-align";
// import { toast } from "sonner";

// import {
//   updateSocialPost,
//   cleanupUnattachedSocialPostMedia,
// } from "@/app/actions/social-post";
// import { uploadFileToStorage } from "@/lib/storage/client-upload";
// import { parseSocialPostContent, getSocialPostText } from "@/lib/social/rich-text";

// export type SocialPostVisibility = "PUBLIC" | "FOLLOWERS" | "ONLY_ME";
// export type SocialPostLayout = "IMAGE_LEFT" | "TEXT_LEFT" | "IMAGE_TOP" | "TEXT_TOP";

// export type SocialPostEditMedia = {
//   id: string;
//   url: string;
//   fileName: string;
//   mimeType: string;
//   type: "IMAGE" | "VIDEO" | "FILE";
//   position: number;
// };

// type SelectedMedia =
//   | {
//       kind: "existing";
//       id: string;
//       url: string;
//       fileName: string;
//       mimeType: string;
//       type: "IMAGE" | "VIDEO" | "FILE";
//     }
//   | {
//       kind: "new";
//       type: "IMAGE" | "VIDEO";
//       id: string;
//       file: File;
//       previewUrl: string;
//       uploadedId?: string;
//       progress: number;
//       uploading: boolean;
//     };

// export type SocialPostEditButtonProps = {
//   postId: string;
//   content: string | null;
//   visibility: SocialPostVisibility;
//   layout: SocialPostLayout;
//   onClose: () => void;
//   media: SocialPostEditMedia[];
// };

// const MAX_FILES = 6;
// const MAX_FILE_SIZE = 256 * 1024 * 1024;

// const ACCEPTED_TYPES = [
//   "image/jpeg",
//   "image/png",
//   "image/webp",
//   "image/avif",
//   "image/gif",
//   "video/mp4",
//   "video/webm",
//   "video/quicktime",
// ];

// function isVideo(type: string) {
//   return type.startsWith("video/");
// }

// export default function SocialPostEditButton({
//   postId,
//   content,
//   visibility: initialVisibility,
//   layout: initialLayout,
//   media: initialMedia,
//   onClose,
// }: SocialPostEditButtonProps) {
//   const router = useRouter();
//   const fileInputRef = useRef<HTMLInputElement>(null);

//   const [visibility, setVisibility] = useState<SocialPostVisibility>(initialVisibility);
//   const [layout, setLayout] = useState<SocialPostLayout>(initialLayout);
//   const [selectedMedia, setSelectedMedia] = useState<SelectedMedia[]>(() =>
//     initialMedia.map((item) => ({
//       kind: "existing",
//       id: item.id,
//       url: item.url,
//       fileName: item.fileName,
//       mimeType: item.mimeType,
//       type: item.type,
//     })),
//   );
//   const [saving, setSaving] = useState(false);

//   const editor = useEditor({
//     extensions: [
//       StarterKit,
//       TextAlign.configure({
//         types: ["heading", "paragraph"],
//       }),
//     ],
//     content: parseSocialPostContent(content) as JSONContent,
//     immediatelyRender: false,
//     editorProps: {
//       attributes: {
//         class:
//           "min-h-[180px] w-full p-4 text-sm leading-7 text-[#4E4558] focus:outline-none prose prose-sm max-w-none",
//       },
//     },
//   });

//   const newMedia = selectedMedia.filter(
//     (item): item is Extract<SelectedMedia, { kind: "new" }> =>
//       item.kind === "new",
//   );

//   const uploading = newMedia.some((item) => item.uploading);
//   const busy = saving || uploading;

//   function releaseNewPreviews(items: SelectedMedia[]) {
//     items.forEach((item) => {
//       if (item.kind === "new") {
//         URL.revokeObjectURL(item.previewUrl);
//       }
//     });
//   }

//   function closeEditor() {
//     if (busy) return;

//     releaseNewPreviews(selectedMedia);
//     setSelectedMedia([]);
//     onClose();
//   }

//   function handleFileSelection(
//     event: ChangeEvent<HTMLInputElement>,
//   ) {
//     const files = Array.from(event.target.files ?? []);
//     event.target.value = "";

//     if (!files.length) return;

//     const accepted: SelectedMedia[] = [];
//     const current = [...selectedMedia];

//     let totalVideos = current.filter(
//       (item) => item.type === "VIDEO",
//     ).length;

//     for (const file of files) {
//       if (current.length + accepted.length >= MAX_FILES) {
//         toast.error("You can attach up to 6 files.");
//         break;
//       }

//       if (!ACCEPTED_TYPES.includes(file.type)) {
//         toast.error(`Unsupported file type: ${file.name}`);
//         continue;
//       }

//       if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
//         toast.error(`${file.name} must be no larger than 256 MiB.`);
//         continue;
//       }

//       if (isVideo(file.type)) {
//         totalVideos += 1;

//         if (totalVideos > 1) {
//           totalVideos -= 1;
//           toast.error("You can attach only one video per post.");
//           continue;
//         }
//       }

//             accepted.push({
//                 kind: "new",
//                 id: crypto.randomUUID(),
//                 file,
//                 previewUrl: URL.createObjectURL(file),
//                 type: isVideo(file.type) ? "VIDEO" : "IMAGE",
//                 progress: 0,
//                 uploading: false,
//             });
//     }

//     setSelectedMedia((currentItems) => [
//       ...currentItems,
//       ...accepted,
//     ]);
//   }

//   function removeMedia(id: string) {
//     if (busy) return;

//     const item = selectedMedia.find((entry) => entry.id === id);

//     if (!item) return;

//     if (item.kind === "new") {
//       URL.revokeObjectURL(item.previewUrl);
//     }

//     setSelectedMedia((current) =>
//       current.filter((entry) => entry.id !== id),
//     );
//   }

//  async function uploadNewMedia(): Promise<{
//   mediaIds: string[];
//   newlyUploadedIds: string[];
// }> {
//   const mediaIds: string[] = [];
//   const newlyUploadedIds: string[] = [];

//   for (const item of newMedia) {
//     if (item.uploadedId) {
//       mediaIds.push(item.uploadedId);
//       continue;
//     }

//     setSelectedMedia((current) =>
//       current.map((entry) =>
//         entry.id === item.id && entry.kind === "new"
//           ? { ...entry, uploading: true }
//           : entry,
//       ),
//     );

//     const result = await uploadFileToStorage({
//       file: item.file,
//       purpose: "SOCIAL_POST",
//       onProgress: (progress) => {
//         setSelectedMedia((current) =>
//           current.map((entry) =>
//             entry.id === item.id && entry.kind === "new"
//               ? { ...entry, progress }
//               : entry,
//           ),
//         );
//       },
//     });

//     mediaIds.push(result.id);
//     newlyUploadedIds.push(result.id);

//     setSelectedMedia((current) =>
//       current.map((entry) =>
//         entry.id === item.id && entry.kind === "new"
//           ? {
//               ...entry,
//               uploadedId: result.id,
//               uploading: false,
//               progress: 100,
//             }
//           : entry,
//       ),
//     );
//   }

//   return { mediaIds, newlyUploadedIds };
// }

//   async function handleSave() {
//     if (!editor || busy) return;

//     const document = editor.getJSON();
//     const serializedContent = JSON.stringify(document);
//     const textLength = getSocialPostText(serializedContent).length;

//     if (textLength > 3000) {
//       toast.error("Your post cannot exceed 3,000 characters.");
//       return;
//     }

//     if (
//       !getSocialPostText(serializedContent).trim() &&
//       selectedMedia.length === 0
//     ) {
//       toast.error("Write something or attach at least one photo or video.");
//       return;
//     }

//     setSaving(true);

//    let newlyUploadedIds: string[] = [];

// try {
//   const uploadResult = await uploadNewMedia();

//   newlyUploadedIds = uploadResult.newlyUploadedIds;

//   const existingMediaIds = selectedMedia
//     .filter(
//       (item): item is Extract<SelectedMedia, { kind: "existing" }> =>
//         item.kind === "existing",
//     )
//     .map((item) => item.id);

//   const mediaIds = [
//     ...existingMediaIds,
//     ...uploadResult.mediaIds,
//   ];

//       const result = await updateSocialPost({
//         postId,
//         content: serializedContent,
//         mediaIds,
//         visibility,
//         layout,
//       });

//       if (!result.success) {
//         throw new Error(result.error || "Unable to update your post.");
//       }

//       releaseNewPreviews(selectedMedia);
//       setSelectedMedia([]);
//       onClose();

//       toast.success("Your post has been updated.");
//       router.refresh();
//     } catch (error) {
//       if (newlyUploadedIds.length > 0) {
//         const cleanup = await cleanupUnattachedSocialPostMedia(
//           newlyUploadedIds,
//         );

//         if (!cleanup.success) {
//           console.error("Uploaded media cleanup failed:", cleanup.error);
//         }
//       }

//       toast.error(
//         error instanceof Error
//           ? error.message
//           : "Unable to update your post.",
//       );
//     } finally {
//       setSaving(false);
//     }
//   }

//   return (
//     <div
//           className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-black/60 p-3 sm:p-6"
//           role="presentation"
//           onClick={() => {
//             if (!busy) closeEditor();
//           }}
//         >
//           <section
//             role="dialog"
//             aria-modal="true"
//             aria-labelledby="edit-social-post-title"
//             className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl"
//             onClick={(event) => event.stopPropagation()}
//           >
//             <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
//               <h2
//                 id="edit-social-post-title"
//                 className="text-lg font-bold text-[#173D35]"
//               >
//                 Edit post
//               </h2>

//               <button
//                 type="button"
//                 onClick={closeEditor}
//                 disabled={busy}
//                 aria-label="Close editor"
//                 className="rounded-full p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50"
//               >
//                 <X className="h-5 w-5" />
//               </button>
//             </div>

//             <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5">
//               <div className="overflow-hidden rounded-xl border border-gray-200">
//                 <EditorContent editor={editor} />
//               </div>

//               <div>
//                 <div className="mb-2 flex items-center justify-between">
//                   <label className="text-sm font-semibold text-[#302044]">
//                     Attachments
//                   </label>
//                   <span className="text-xs text-[#91889A]">
//                     {selectedMedia.length}/{MAX_FILES}
//                   </span>
//                 </div>

//                 {selectedMedia.length > 0 && (
//                   <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
//                     {selectedMedia.map((item) => {
//                       const url =
//                         item.kind === "existing"
//                           ? item.url
//                           : item.previewUrl;

//                       const type = item.type;
//                       const name =
//                         item.kind === "existing"
//                           ? item.fileName
//                           : item.file.name;

//                       return (
//                         <div
//                           key={item.id}
//                           className="relative overflow-hidden rounded-xl border border-gray-200 bg-gray-50"
//                         >
//                           {type === "VIDEO" ? (
//                             <video
//                               src={url}
//                               controls
//                               preload="metadata"
//                               className="h-32 w-full object-contain"
//                             />
//                           ) : type === "IMAGE" ? (
//                             <Image
//                               src={url}
//                               alt={name}
//                               width={400}
//                               height={300}
//                               unoptimized
//                               className="h-32 w-full object-cover"
//                             />
//                           ) : (
//                             <div className="flex h-32 flex-col items-center justify-center gap-2 px-3 text-center text-[#655B70]">
//                               <FileText className="h-8 w-8" />
//                               <span className="max-w-full break-all text-xs font-medium">
//                                 {name}
//                               </span>
//                               <span className="text-[10px] uppercase tracking-wide text-[#91889A]">
//                                 Existing file attachment
//                               </span>
//                             </div>
//                           )}

//                           <button
//                             type="button"
//                             onClick={() => removeMedia(item.id)}
//                             disabled={busy}
//                             aria-label={`Remove ${name}`}
//                             className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white hover:bg-black disabled:opacity-50"
//                           >
//                             <X className="h-4 w-4" />
//                           </button>

//                           {item.kind === "new" && item.uploading && (
//                             <div className="absolute inset-x-0 bottom-0 bg-black/70 px-2 py-1 text-xs text-white">
//                               Uploading {item.progress}%
//                             </div>
//                           )}

//                           {item.kind === "new" && item.uploadedId && (
//                             <div className="absolute bottom-2 left-2 rounded-full bg-[#147D72] px-2 py-1 text-[10px] font-bold text-white">
//                               Uploaded
//                             </div>
//                           )}
//                         </div>
//                       );
//                     })}
//                   </div>
//                 )}

//                 <input
//                   ref={fileInputRef}
//                   type="file"
//                   accept={ACCEPTED_TYPES.join(",")}
//                   multiple
//                   onChange={handleFileSelection}
//                   disabled={busy || selectedMedia.length >= MAX_FILES}
//                   className="hidden"
//                 />

//                 <button
//                   type="button"
//                   onClick={() => fileInputRef.current?.click()}
//                   disabled={busy || selectedMedia.length >= MAX_FILES}
//                   className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[#147D72]/20 px-3 py-2 text-sm font-semibold text-[#147D72] hover:bg-[#147D72]/10 disabled:opacity-40"
//                 >
//                   <ImagePlus className="h-4 w-4" />
//                   Add photo or video
//                 </button>
//               </div>

//               <div className="grid gap-4 sm:grid-cols-2">
//                 <div>
//                   <label
//                     htmlFor={`edit-visibility-${postId}`}
//                     className="mb-2 block text-sm font-semibold text-[#302044]"
//                   >
//                     Post visibility
//                   </label>
//                   <select
//                     id={`edit-visibility-${postId}`}
//                     value={visibility}
//                     onChange={(event) =>
//                       setVisibility(event.target.value as SocialPostVisibility)
//                     }
//                     disabled={busy}
//                     className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm"
//                   >
//                     <option value="PUBLIC">Public</option>
//                     <option value="FOLLOWERS">Followers</option>
//                     <option value="ONLY_ME">Only me</option>
//                   </select>
//                 </div>

//                 <div>
//                   <label
//                     htmlFor={`edit-layout-${postId}`}
//                     className="mb-2 block text-sm font-semibold text-[#302044]"
//                   >
//                     Post layout
//                   </label>
//                   <select
//                     id={`edit-layout-${postId}`}
//                     value={layout}
//                     onChange={(event) =>
//                       setLayout(event.target.value as SocialPostLayout)
//                     }
//                     disabled={busy}
//                     className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm"
//                   >
//                     <option value="TEXT_TOP">Text above media</option>
//                     <option value="IMAGE_TOP">Media above text</option>
//                     <option value="IMAGE_LEFT">Media on left</option>
//                     <option value="TEXT_LEFT">Text on left</option>
//                   </select>
//                 </div>
//               </div>
//             </div>

//             <div className="flex flex-wrap justify-end gap-3 border-t border-gray-100 px-5 py-4">
//               <button
//                 type="button"
//                 onClick={closeEditor}
//                 disabled={busy}
//                 className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
//               >
//                 Cancel
//               </button>

//               <button
//                 type="button"
//                 onClick={handleSave}
//                 disabled={busy || !editor}
//                 className="inline-flex items-center gap-2 rounded-xl bg-[#147D72] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#10685F] disabled:cursor-not-allowed disabled:opacity-50"
//               >
//                 {busy ? (
//                   <Loader2 className="h-4 w-4 animate-spin" />
//                 ) : (
//                   <Save className="h-4 w-4" />
//                 )}
//                 {busy ? "Saving..." : "Save changes"}
//               </button>
//             </div>
//           </section>
//     </div>
//   );
// }
