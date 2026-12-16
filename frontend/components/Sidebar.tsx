"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import LogoutButton from "./LogoutButton";
import { getProfile, EmployeeProfile } from "../lib/api";

const navigation = [
    { href: "/dashboard", label: "Dashboard", icon: "▦" },
    { href: "/chat", label: "AI Chat", icon: "✧" },
    { href: "/search", label: "Global Search", icon: "⌕" },
    { href: "/documents", label: "Documents", icon: "▤" },
    { href: "/settings", label: "My Profile", icon: "◉" },
];

export default function Sidebar() {
    const pathname = usePathname();
    const [isAdmin, setIsAdmin] = useState(false);
    const [profile, setProfile] = useState<EmployeeProfile | null>(null);
    const [currentDateTime, setCurrentDateTime] = useState<Date | null>(null);
    const [collapsed, setCollapsed] = useState(false);
    const [notificationsOpen, setNotificationsOpen] = useState(false);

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

    const linkClass = (href: string) => {
        const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(href + "/"));
        return [
            "flex items-center rounded-lg py-3 text-sm font-medium transition-colors",
            collapsed ? "justify-center px-2" : "gap-3 px-4",
            active ? "bg-indigo-600 text-white shadow-sm" : "text-gray-300 hover:bg-gray-800 hover:text-white",
        ].join(" ");
    };

    return (
        <aside
            className={`
                sticky top-0 flex h-screen shrink-0 flex-col
                bg-gray-950 p-4 text-white transition-all duration-200
                ${collapsed ? "w-20" : "w-64"}
            `}
        >
            <div className={`mb-6 flex items-center ${collapsed ? "justify-center" : "justify-between"}`}>
                {!collapsed && (
                    <div>
                        <h1 className="text-xl font-bold">Enterprise GPT</h1>
                        <p className="mt-1 text-sm text-gray-400">AI Knowledge Assistant</p>
                    </div>
                )}
                <button
                    type="button"
                    onClick={() => setCollapsed(value => !value)}
                    className="rounded-lg p-2 text-gray-300 hover:bg-gray-800 hover:text-white"
                    aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                    title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                >
                    {collapsed ? "»" : "«"}
                </button>
            </div>

            {!collapsed && (
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-gray-500">
                    Workspace
                </p>
            )}

            <div className="mb-5 space-y-2">
                <Link
                    href="/documents"
                    className={`flex items-center rounded-lg border border-indigo-400/30 bg-indigo-500/10 py-2.5 text-sm font-semibold text-indigo-200 hover:bg-indigo-500/20 ${collapsed ? "justify-center px-2" : "gap-3 px-3"}`}
                    title="Upload document"
                >
                    <span aria-hidden="true">＋</span>
                    {!collapsed && <span>Upload document</span>}
                </Link>
                <Link
                    href="/chat"
                    className={`flex items-center rounded-lg border border-gray-800 py-2.5 text-sm font-medium text-gray-200 hover:bg-gray-800 ${collapsed ? "justify-center px-2" : "gap-3 px-3"}`}
                    title="Start a new AI chat"
                >
                    <span aria-hidden="true">✧</span>
                    {!collapsed && <span>New AI chat</span>}
                </Link>
            </div>

            {!collapsed && (
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-gray-500">
                    Navigation
                </p>
            )}

            <nav className="flex-1 space-y-1" aria-label="Main navigation">
                {navigation.map(item => (
                    <Link
                        key={item.href}
                        href={item.href}
                        className={linkClass(item.href)}
                        title={item.label}
                        aria-current={pathname === item.href ? "page" : undefined}
                    >
                        <span className="w-5 text-center text-base" aria-hidden="true">{item.icon}</span>
                        {!collapsed && <span>{item.label}</span>}
                    </Link>
                ))}

                {isAdmin && (
                    <>
                        <Link
                            href="/admin"
                            className={linkClass("/admin")}
                            title="Admin Panel"
                            aria-current={pathname === "/admin" ? "page" : undefined}
                        >
                            <span className="w-5 text-center text-base" aria-hidden="true">⚙</span>
                            {!collapsed && <span>Admin Panel</span>}
                        </Link>
                        <Link
                            href="/admin/system"
                            className={linkClass("/admin/system")}
                            title="System Monitoring"
                            aria-current={pathname === "/admin/system" ? "page" : undefined}
                        >
                            <span className="w-5 text-center text-base" aria-hidden="true">◉</span>
                            {!collapsed && <span>System Monitoring</span>}
                        </Link>
                    </>
                )}
            </nav>

            <div className="relative mb-3">
                <button
                    type="button"
                    onClick={() => setNotificationsOpen(value => !value)}
                    className={`flex w-full items-center rounded-lg py-3 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white ${collapsed ? "justify-center px-2" : "gap-3 px-4"}`}
                    aria-expanded={notificationsOpen}
                    aria-controls="sidebar-notifications"
                    title="Notifications"
                >
                    <span aria-hidden="true">♧</span>
                    {!collapsed && <span>Notifications</span>}
                </button>
                {notificationsOpen && (
                    <div
                        id="sidebar-notifications"
                        className={`absolute bottom-full z-20 mb-2 w-64 rounded-xl border border-gray-700 bg-gray-900 p-4 shadow-xl ${collapsed ? "left-14" : "left-0"}`}
                        role="status"
                    >
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold text-white">Notifications</p>
                            <button
                                type="button"
                                onClick={() => setNotificationsOpen(false)}
                                className="text-xs text-gray-400 hover:text-white"
                                aria-label="Close notifications"
                            >
                                Close
                            </button>
                        </div>
                        <p className="mt-2 text-xs leading-5 text-gray-400">
                            Notification delivery is not connected yet. This panel will show document and system updates when a notification service is enabled.
                        </p>
                    </div>
                )}
            </div>

            <div className="mb-3 rounded-xl border border-gray-800 bg-gray-900 p-3">
                <div className={`flex items-center ${collapsed ? "justify-center" : "gap-3"}`}>
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">
                        {(profile?.name || profile?.email || "U").trim().charAt(0).toUpperCase()}
                    </div>
                    {!collapsed && (
                        <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-white">
                                {profile?.name || "Your profile"}
                            </p>
                            <p className="truncate text-xs text-gray-400">
                                {profile?.job_title || profile?.department || profile?.email || "Employee"}
                            </p>
                        </div>
                    )}
                </div>
                {!collapsed && profile?.department && profile?.job_title && (
                    <p className="mt-2 truncate text-xs text-gray-500">{profile.department}</p>
                )}

                {!collapsed && (
                    <div className="mt-3 border-t border-gray-800 pt-3" aria-live="off">
                        <p className="text-xs text-gray-400">{dateText || "Loading date…"}</p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-white">{timeText || "Loading time…"}</p>
                        <p className="mt-1 text-[10px] uppercase tracking-wider text-gray-500">India Standard Time (IST)</p>
                    </div>
                )}
            </div>

            <div title="Logout">
                <LogoutButton />
            </div>
        </aside>
    );
}
