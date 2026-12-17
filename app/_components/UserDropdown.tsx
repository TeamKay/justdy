
"use client";

import Link from "next/link";
import {
  LayoutDashboard,
  Settings,
  LogOutIcon,
  UserRound,
} from "lucide-react";

import { useSignOut } from "@/hooks/use-signout";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "./ui/avatar";
import { Button } from "./ui/button";

interface UserDropdownProps {
  email: string;
  image: string;
  name: string;
  role: string;
  dashboardHref: string;
  settingsHref: string;
  profileHref?: string | null;
}

export function UserDropdown({
  email,
  image,
  name,
  dashboardHref,
  settingsHref,
  profileHref,
}: UserDropdownProps) {
  const handleSignOut = useSignOut();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          aria-label="Open account menu"
          className="relative h-10 w-10 rounded-full bg-[#173D35] p-0 text-white transition-all hover:bg-[#245548] hover:ring-2 hover:ring-[#147D72]/30"
        >
          <Avatar className="h-9 w-9 border border-white/20">
            <AvatarImage src={image} alt={name} />
            <AvatarFallback className="bg-[#147D72] text-sm font-semibold text-white">
              {name.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        className="w-60 rounded-xl border border-[#173D35]/10 bg-white p-2 shadow-xl"
        align="end"
        forceMount
      >
        <DropdownMenuLabel className="px-3 py-2 font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-semibold text-[#173D35]">
              {name}
            </p>
            <p className="truncate text-xs text-[#777777]">
              {email}
            </p>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          {profileHref && (
            <DropdownMenuItem asChild>
              <Link
                href={profileHref}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5"
              >
                <UserRound className="h-4 w-4 text-[#147D72]" />
                <span>View Profile</span>
              </Link>
            </DropdownMenuItem>
          )}

          <DropdownMenuItem asChild>
            <Link
              href={dashboardHref}
              className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5"
            >
              <LayoutDashboard className="h-4 w-4 text-[#147D72]" />
              <span>My Dashboard</span>
            </Link>
          </DropdownMenuItem>

          <DropdownMenuItem asChild>
            <Link
              href={settingsHref}
              className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5"
            >
              <Settings className="h-4 w-4 text-[#147D72]" />
              <span>Settings</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onClick={handleSignOut}
          className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-red-600 focus:bg-red-50 focus:text-red-700"
        >
          <LogOutIcon className="h-4 w-4" />
          <span>Sign out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
