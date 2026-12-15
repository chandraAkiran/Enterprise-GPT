"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase/client";
import { EmployeeProfile, getAdminEmployees, updateEmployeeRole } from "../../../lib/api";

export default function AdminEmployeesPage() {
    const router = useRouter();
    const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [savingId, setSavingId] = useState<string | null>(null);

    async function loadEmployees() {
        const data = await getAdminEmployees();
        setEmployees(data.employees);
    }

    useEffect(() => {
        async function load() {
            try {
                const supabase = createClient();
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) {
                    router.push("/login");
                    return;
                }
                const { data: profile, error: profileError } = await supabase
                    .from("profiles").select("role").eq("id", user.id).single();
                if (profileError || profile?.role !== "admin") {
                    router.push("/dashboard");
                    return;
                }
                await loadEmployees();
            } catch (e) {
                setError(e instanceof Error ? e.message : "Unable to load employees");
            } finally {
                setLoading(false);
            }
        }
        load();
    }, [router]);

    async function changeRole(employee: EmployeeProfile, role: "user" | "admin") {
        if (employee.role === role) return;
        const confirmed = window.confirm(
            `Change ${employee.email || employee.id} to ${role === "admin" ? "Administrator" : "Employee"}?`
        );
        if (!confirmed) return;
        setSavingId(employee.id);
        setError("");
        try {
            await updateEmployeeRole(employee.id, role);
            await loadEmployees();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Unable to update role");
        } finally {
            setSavingId(null);
        }
    }

    if (loading) return <main className="p-8 text-sm text-slate-500">Loading employees…</main>;

    return (
        <main className="min-h-screen bg-slate-50 p-6 md:p-10">
            <div className="mx-auto max-w-5xl">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-950">Employee Management</h1>
                        <p className="mt-2 text-slate-500">Manage employee details and administrator privileges.</p>
                    </div>
                    <button onClick={() => router.push("/admin")} className="rounded-lg border bg-white px-4 py-2 text-sm">Back to Admin Panel</button>
                </div>
                {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
                <div className="mt-7 overflow-x-auto rounded-xl border bg-white">
                    <table className="w-full min-w-[760px] text-left text-sm">
                        <thead className="bg-slate-100 text-slate-600">
                            <tr>
                                {["Employee", "Department", "Job title", "Access level", "Action"].map(label =>
                                    <th key={label} className="px-4 py-3 font-semibold">{label}</th>
                                )}
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {employees.map(employee => (
                                <tr key={employee.id}>
                                    <td className="px-4 py-4">
                                        <p className="font-medium text-slate-900">{employee.name || "Name not set"}</p>
                                        <p className="text-xs text-slate-500">{employee.email || employee.id}</p>
                                    </td>
                                    <td className="px-4 py-4">{employee.department || "—"}</td>
                                    <td className="px-4 py-4">{employee.job_title || "—"}</td>
                                    <td className="px-4 py-4">{employee.role === "admin" ? "Administrator" : "Employee"}</td>
                                    <td className="px-4 py-4">
                                        <select
                                            aria-label={`Access level for ${employee.email || employee.id}`}
                                            value={employee.role}
                                            disabled={savingId === employee.id}
                                            onChange={e => changeRole(employee, e.target.value as "user" | "admin")}
                                            className="rounded-lg border bg-white px-3 py-2 disabled:opacity-50"
                                        >
                                            <option value="user">Employee</option>
                                            <option value="admin">Administrator</option>
                                        </select>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {employees.length === 0 && <p className="p-8 text-center text-slate-500">No employee profiles found.</p>}
                </div>
            </div>
        </main>
    );
}
