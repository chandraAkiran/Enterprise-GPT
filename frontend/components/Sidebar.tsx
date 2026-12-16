"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import LogoutButton from "./LogoutButton";
import { getProfile, EmployeeProfile } from "../lib/api";

export default function Sidebar() {
    const [isAdmin, setIsAdmin] = useState(false);
    const [profile, setProfile] = useState<EmployeeProfile | null>(null);
    const [currentDateTime, setCurrentDateTime] = useState<Date | null>(null);

    useEffect(() => {
        let active = true;

        async function loadProfile() {
            try {
                const data = await getProfile();
                const current = data.profile as EmployeeProfile;
                if (!active) return;
                setProfile(current);
                setIsAdmin(current.role === "admin");
            } catch {
                if (!active) return;
                setProfile(null);
                setIsAdmin(false);
            }
        }

        loadProfile();
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        const updateClock = () => setCurrentDateTime(new Date());
        updateClock();
        const intervalId = window.setInterval(updateClock, 1000);
        return () => window.clearInterval(intervalId);
    }, []);

    const dateText = currentDateTime?.toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        weekday: "long",
        day: "2-digit",
        month: "short",
        year: "numeric",
    });

    const timeText = currentDateTime?.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
    });

    return (
        <aside
            className="
                w-64
                min-h-screen
                bg-gray-950
                text-white
                p-6
                flex
                flex-col
            "
        >
            {/* Title */}
            <div className="mb-10">
                <h1 className="text-xl font-bold">
                    Enterprise GPT
                </h1>

                <p className="text-gray-400 text-sm mt-1">
                    AI Knowledge Assistant
                </p>
            </div>

            {/* Navigation */}
            <nav className="space-y-2 flex-1">
                <Link
                    href="/dashboard"
                    className="
                        block
                        px-4
                        py-3
                        rounded-lg
                        hover:bg-gray-800
                    "
                >
                    Dashboard
                </Link>

                <Link
                    href="/chat"
                    className="
                        block
                        px-4
                        py-3
                        rounded-lg
                        hover:bg-gray-800
                    "
                >
                    AI Chat
                </Link>

                <Link
                    href="/settings"
                    className="
                        block
                        px-4
                        py-3
                        rounded-lg
                        hover:bg-gray-800
                    "
                >
                    My Profile
                </Link>

                <Link
                    href="/documents"
                    className="
                        block
                        px-4
                        py-3
                        rounded-lg
                        hover:bg-gray-800
                    "
                >
                    Documents
                </Link>

                {/* Only admins can see this link */}
                {isAdmin && (
                    <Link
                        href="/admin"
                        className="
                            block
                            px-4
                            py-3
                            rounded-lg
                            hover:bg-gray-800
                        "
                    >
                        Admin Panel
                    </Link>
                )}
            </nav>

            <div className="mb-4 rounded-xl border border-gray-800 bg-gray-900 p-4">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">
                        {(profile?.name || profile?.email || "U").trim().charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                            {profile?.name || "Your profile"}
                        </p>
                        <p className="truncate text-xs text-gray-400">
                            {profile?.job_title || profile?.department || profile?.email || "Employee"}
                        </p>
                    </div>
                </div>
                {profile?.department && profile?.job_title && (
                    <p className="mt-2 truncate text-xs text-gray-500">
                        {profile.department}
                    </p>
                )}

                <div className="mt-3 border-t border-gray-800 pt-3" aria-live="off">
                    <p className="text-xs text-gray-400">
                        {dateText || "Loading date…"}
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-white">
                        {timeText || "Loading time…"}
                    </p>
                    <p className="mt-1 text-[10px] uppercase tracking-wider text-gray-500">
                        India Standard Time (IST)
                    </p>
                </div>
            </div>

            <LogoutButton />
        </aside>
    );
}
