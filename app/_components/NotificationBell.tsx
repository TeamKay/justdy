
"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, RefreshCw } from "lucide-react";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  message: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

type NotificationResponse = {
  notifications: NotificationItem[];
  unreadCount: number;
};

export default function NotificationBell() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [busyNotificationId, setBusyNotificationId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();

  // Prevent older polling responses from overwriting newer data.
  const requestVersionRef = useRef(0);

  const refresh = useCallback(async () => {
    const requestVersion = ++requestVersionRef.current;

    try {
      const response = await fetch("/api/notifications", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Unable to load notifications.");
      }

      const data = (await response.json()) as NotificationResponse;

      if (requestVersion !== requestVersionRef.current) return;

      setItems(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
      setError(null);
    } catch (err) {
      if (requestVersion !== requestVersionRef.current) return;

      console.error("Unable to refresh notifications", err);
      setError("Unable to load notifications. Please try again.");
    } finally {
      if (requestVersion === requestVersionRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => {
      void refresh();
    }, 0);

    const interval = window.setInterval(() => {
      void refresh();
    }, 30_000);

    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(interval);

      // Invalidate any outstanding refresh request.
      requestVersionRef.current += 1;
    };
  }, [refresh]);

  async function markAllRead() {
    if (markingAll || unreadCount === 0) return;

    setMarkingAll(true);
    setError(null);

    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });

      if (!response.ok) {
        throw new Error("Unable to mark notifications as read.");
      }

      // Invalidate an older polling response before updating local state.
      requestVersionRef.current += 1;

      const readAt = new Date().toISOString();

      setItems((current) =>
        current.map((item) => ({
          ...item,
          readAt: item.readAt ?? readAt,
        })),
      );
      setUnreadCount(0);

      await refresh();
    } catch (err) {
      console.error("Unable to mark all notifications as read", err);
      setError("Could not mark all notifications as read. Please try again.");
    } finally {
      setMarkingAll(false);
    }
  }

  async function openNotification(item: NotificationItem) {
    if (busyNotificationId || markingAll) return;

    setError(null);

    if (item.readAt) {
      setOpen(false);

      if (item.href) {
        router.push(item.href);
      }

      return;
    }

    setBusyNotificationId(item.id);

    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [item.id] }),
      });

      if (!response.ok) {
        throw new Error("Unable to mark this notification as read.");
      }

      requestVersionRef.current += 1;

      const readAt = new Date().toISOString();

      setItems((current) =>
        current.map((notification) =>
          notification.id === item.id
            ? { ...notification, readAt }
            : notification,
        ),
      );

      setUnreadCount((count) => Math.max(0, count - 1));

      // Close only after the server confirms the update.
      setOpen(false);

      if (item.href) {
        router.push(item.href);
      }

      // Reconcile the optimistic state with the server.
      void refresh();
    } catch (err) {
      console.error("Unable to open notification", err);
      setError("Could not update this notification. Please try again.");
    } finally {
      setBusyNotificationId(null);
    }
  }

  return (
    <div className={`relative ${open ? "z-[9999]" : "z-0"}`}>
      <button
        type="button"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        aria-controls="notification-panel"
        onClick={() => setOpen((value) => !value)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-[#9eaf32] text-white transition hover:bg-[#62683d]"
      >
        <Bell className="h-5 w-5" />

        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500 ring-2 ring-background" />
        )}
      </button>

      {open && (
        <div
          id="notification-panel"
          className="absolute right-0 z-[9999] mt-2 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-background shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <p className="font-semibold">Notifications</p>
              <p className="text-xs text-muted-foreground">
                {unreadCount} unread
              </p>
            </div>

            <button
              type="button"
              disabled={markingAll || unreadCount === 0}
              onClick={() => void markAllRead()}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              {markingAll ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              {markingAll ? "Marking..." : "Mark all read"}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 border-b border-border bg-destructive/5 px-4 py-3"
            >
              <p className="text-xs text-destructive">{error}</p>

              <button
                type="button"
                onClick={() => void refresh()}
                className="shrink-0 text-xs font-semibold text-primary hover:underline"
              >
                Retry
              </button>
            </div>
          )}

          <div
            className="max-h-[min(28rem,70vh)] overflow-y-auto"
            aria-live="polite"
          >
            {loading ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                Loading notifications...
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                You’re all caught up.
              </p>
            ) : (
              items.map((item) => {
                const isBusy = busyNotificationId === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={Boolean(busyNotificationId) || markingAll}
                    onClick={() => void openNotification(item)}
                    className={`block w-full border-b border-border/70 px-4 py-3 text-left transition hover:bg-muted/50 disabled:cursor-wait ${
                      !item.readAt ? "bg-primary/4" : ""
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          !item.readAt
                            ? "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]"
                            : "bg-transparent"
                        }`}
                      />

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{item.title}</p>

                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          {item.message}
                        </p>

                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {new Date(item.createdAt).toLocaleString()}
                        </p>
                      </div>

                      {isBusy && (
                        <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
