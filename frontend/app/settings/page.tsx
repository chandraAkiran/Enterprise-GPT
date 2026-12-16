"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getProfile, updateProfile, EmployeeProfile } from "../../lib/api";
import { createClient } from "../../lib/supabase/client";

export default function SettingsPage() {
    const router = useRouter();
    const [profile, setProfile] = useState<EmployeeProfile | null>(null);
    const [name, setName] = useState("");
    const [department, setDepartment] = useState("");
    const [jobTitle, setJobTitle] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        async function load() {
            try {
                const supabase = createClient();
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) {
                    router.push("/login");
                    return;
                }
                const data = await getProfile();
                const current = data.profile as EmployeeProfile;
                setProfile(current);
                setName(current.name || "");
                setDepartment(current.department || "");
                setJobTitle(current.job_title || "");
            } catch (e) {
                setError(e instanceof Error ? e.message : "Unable to load profile");
            } finally {
                setLoading(false);
            }
        }
        load();
    }, [router]);

    async function save(event: FormEvent) {
        event.preventDefault();
        setSaving(true);
        setError("");
        setNotice("");
        try {
            const data = await updateProfile({
                name,
                department,
                job_title: jobTitle,
            });
            setProfile(data.profile as EmployeeProfile);
            setNotice("Profile updated successfully.");
        } catch (e) {
            setError(e instanceof Error ? e.message : "Unable to save profile");
        } finally {
            setSaving(false);
        }
    }

    if (loading) return <main className="p-8 text-sm text-slate-500">Loading profile…</main>;

    return (
        <main className="min-h-screen bg-slate-50 p-6 md:p-10">
            <div className="mx-auto max-w-3xl">
                <h1 className="text-3xl font-bold text-slate-950">My Profile</h1>
                <p className="mt-2 text-slate-500">Manage your employee information.</p>

                {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
                {notice && <p role="status" className="mt-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}

                <section aria-label="Saved profile details" className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h2 className="text-base font-semibold text-slate-900">Saved profile</h2>
                            <p className="mt-1 text-sm text-slate-500">Your profile information currently stored in Enterprise GPT.</p>
                        </div>
                        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Current</span>
                    </div>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Full name</p>
                            <p className="mt-1 text-sm font-semibold text-slate-800">{profile?.name || "Not provided"}</p>
                        </div>
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Email address</p>
                            <p className="mt-1 text-sm font-semibold text-slate-800">{profile?.email || "Not available"}</p>
                        </div>
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Department</p>
                            <p className="mt-1 text-sm font-semibold text-slate-800">{profile?.department || "Not provided"}</p>
                        </div>
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Job title</p>
                            <p className="mt-1 text-sm font-semibold text-slate-800">{profile?.job_title || "Not provided"}</p>
                        </div>
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Access level</p>
                            <p className="mt-1 text-sm font-semibold text-slate-800">{profile?.role === "admin" ? "Administrator" : "Employee"}</p>
                        </div>
                    </div>
                </section>

                <form onSubmit={save} className="mt-7 space-y-5 rounded-xl border bg-white p-6 shadow-sm">
                    <label className="block text-sm font-medium text-slate-700">
                        Email address
                        <input value={profile?.email || ""} readOnly className="mt-2 w-full rounded-lg border bg-slate-100 px-3 py-2.5 text-slate-500" />
                        <span className="mt-1 block text-xs text-slate-400">Email is managed by your sign-in account.</span>
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                        Full name
                        <input value={name} onChange={e => setName(e.target.value)} maxLength={120} className="mt-2 w-full rounded-lg border px-3 py-2.5" />
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                        Department
                        <input value={department} onChange={e => setDepartment(e.target.value)} maxLength={120} placeholder="e.g. Human Resources" className="mt-2 w-full rounded-lg border px-3 py-2.5" />
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                        Job title
                        <input value={jobTitle} onChange={e => setJobTitle(e.target.value)} maxLength={120} placeholder="e.g. Data Analyst" className="mt-2 w-full rounded-lg border px-3 py-2.5" />
                    </label>
                    <div className="rounded-lg bg-slate-50 p-4 text-sm">
                        <span className="text-slate-500">Access level: </span>
                        <strong>{profile?.role === "admin" ? "Administrator" : "Employee"}</strong>
                        <p className="mt-1 text-xs text-slate-500">Only an administrator can change your access level.</p>
                    </div>
                    <div className="flex justify-end">
                        <button disabled={saving} className="rounded-lg bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                            {saving ? "Saving…" : "Save profile"}
                        </button>
                    </div>
                </form>
            </div>
        </main>
    );
}
