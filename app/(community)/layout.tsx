
import type { ReactNode } from "react";
import CommunityShell from "../_components/community/CommunityShell";



export const metadata = {
  title: "Learning Community | Justdy",
  description:
    "Connect, share questions, exchange ideas and learn together in the Justdy community.",
};

export default function CommunityLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <CommunityShell>{children}</CommunityShell>;
}
