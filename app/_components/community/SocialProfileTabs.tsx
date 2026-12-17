"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";

type ProfileTab = "posts" | "questions" | "answers" | "about" | "settings";

export default function SocialProfileTabs({
  posts,
  questions,
  answers,
  about,
  settings,
  showSettings,
}: {
  posts: ReactNode;
  questions: ReactNode;
  answers: ReactNode;
  about: ReactNode;
  settings: ReactNode;
  showSettings: boolean;
}) {
  const [activeTab, setActiveTab] = useState<ProfileTab>("posts");

  const tabs: { id: ProfileTab; label: string }[] = [
    { id: "posts", label: "Posts" },
    { id: "questions", label: "Questions" },
    { id: "answers", label: "Answers" },
    { id: "about", label: "About" },
    ...(showSettings ? [{ id: "settings" as const, label: "Settings" }] : []),
  ];

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const currentIndex = tabs.findIndex((tab) => tab.id === activeTab);
    let nextIndex = currentIndex;

    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    else return;

    event.preventDefault();
    setActiveTab(tabs[nextIndex].id);
    document.getElementById(`profile-tab-${tabs[nextIndex].id}`)?.focus();
  }

  const activeContent =
    activeTab === "posts"
      ? posts
      : activeTab === "questions"
        ? questions
        : activeTab === "answers"
          ? answers
          : activeTab === "about"
            ? about
            : showSettings
              ? settings
              : posts;

  return (
    <div className="min-w-0">
      <nav
        aria-label="Profile sections"
        role="tablist"
        className="sticky top-0 z-20 flex h-12 items-stretch gap-1 overflow-x-auto border-b border-[#3b4148] bg-[#20252b] px-3"
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`profile-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`profile-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={handleTabKeyDown}
              className={`flex shrink-0 items-center justify-center border-b-2 px-4 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-400 ${
                selected
                  ? "border-teal-400 text-teal-300"
                  : "border-transparent text-slate-400 hover:text-teal-300"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
      <section
        id={`profile-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`profile-tab-${activeTab}`}
        tabIndex={0}
        className="min-h-[40vh] outline-none"
      >
        {activeContent}
      </section>
    </div>
  );
}
