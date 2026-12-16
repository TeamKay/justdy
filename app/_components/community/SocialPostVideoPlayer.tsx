
"use client";

import { useCallback, useEffect, useRef } from "react";

type VideoWatchEvent =
  | "IMPRESSION"
  | "PLAY"
  | "PROGRESS"
  | "COMPLETE";

type SocialPostVideoPlayerProps = {
  postId: string;
  src: string;
  className?: string;
  preload?: "none" | "metadata" | "auto";
};

export default function SocialPostVideoPlayer({
  postId,
  src,
  className = "max-h-[480px] w-full object-contain",
  preload = "metadata",
}: SocialPostVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const sessionKeyRef = useRef<string | null>(null);

  const eventQueueRef = useRef<Promise<boolean>>(
    Promise.resolve(true),
  );

  const impressionSentRef = useRef(false);
  const lastCheckpointAtRef = useRef<number | null>(null);

  const trackEvent = useCallback(
    (
      event: VideoWatchEvent,
      watchedMs = 0,
      progressPercent = 0,
    ): Promise<boolean> => {
      const sessionKey = sessionKeyRef.current;

      if (!sessionKey) {
        return Promise.resolve(false);
      }

      const task = eventQueueRef.current.then(async () => {
        const response = await fetch("/api/social/video-watch", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            postId,
            sessionKey,
            event,
            provider: "DIRECT",
            watchedMs,
            progressPercent,
          }),
        });

        if (!response.ok) {
          return false;
        }

        const result = await response.json();

        return result.success === true;
      });

      const safeTask = task.catch((error: unknown) => {
        console.error(
          "[Justdy video player] Tracking failed:",
          error,
        );

        return false;
      });

      eventQueueRef.current = safeTask;

      return safeTask;
    },
    [postId],
  );

  useEffect(() => {
    sessionKeyRef.current = crypto.randomUUID().replaceAll("-", "");

    const video = videoRef.current;

    if (!video) return;

    if (!("IntersectionObserver" in window)) {
      impressionSentRef.current = true;
      void trackEvent("IMPRESSION");
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];

        if (
          entry?.isIntersecting &&
          entry.intersectionRatio >= 0.5 &&
          !impressionSentRef.current
        ) {
          impressionSentRef.current = true;
          void trackEvent("IMPRESSION");
          observer.disconnect();
        }
      },
      {
        threshold: 0.5,
      },
    );

    observer.observe(video);

    return () => {
      observer.disconnect();
    };
  }, [trackEvent]);

  const saveProgress = useCallback(
    async (finalProgress = false): Promise<boolean> => {
      const video = videoRef.current;

      if (
        !video ||
        !Number.isFinite(video.duration) ||
        video.duration <= 0
      ) {
        return false;
      }

      const now = Date.now();

      const previousCheckpoint =
        lastCheckpointAtRef.current ?? now;

      const watchedMs = Math.min(
        15_000,
        Math.max(0, now - previousCheckpoint),
      );

      lastCheckpointAtRef.current = now;

      const progressPercent = finalProgress
        ? 100
        : Math.min(
            100,
            Math.floor(
              (video.currentTime / video.duration) * 100,
            ),
          );

      return trackEvent(
        "PROGRESS",
        watchedMs,
        progressPercent,
      );
    },
    [trackEvent],
  );

  const handlePlay = () => {
    lastCheckpointAtRef.current = Date.now();

    void trackEvent("PLAY");
  };

  const handleTimeUpdate = () => {
    const lastCheckpoint = lastCheckpointAtRef.current;

    if (
      lastCheckpoint === null ||
      Date.now() - lastCheckpoint < 5_000
    ) {
      return;
    }

    void saveProgress();
  };

  const handlePause = () => {
    const video = videoRef.current;

    if (!video || video.ended) return;

    void saveProgress();
  };

  const handleEnded = async () => {
    // Save 100% progress first. The server requires
    // previously recorded progress of at least 90%.
    const progressSaved = await saveProgress(true);

    if (!progressSaved) {
      console.warn(
        "[Justdy video player] Completion was not recorded because final progress could not be saved.",
      );

      return;
    }

    const completionSaved = await trackEvent(
      "COMPLETE",
      0,
      100,
    );

    if (!completionSaved) {
      console.warn(
        "[Justdy video player] Video completion could not be recorded.",
      );
    }
  };

  return (
    <video
      ref={videoRef}
      src={src}
      controls
      playsInline
      preload={preload}
      onPlay={handlePlay}
      onTimeUpdate={handleTimeUpdate}
      onPause={handlePause}
      onEnded={handleEnded}
      className={className}
    >
      Your browser does not support video playback.
    </video>
  );
}
