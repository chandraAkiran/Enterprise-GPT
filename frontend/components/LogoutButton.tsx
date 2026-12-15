"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LogoutButton() {
    const router = useRouter();

    async function logout() {
        // Create the browser client only after a user interaction.
        // This avoids requiring public Supabase environment variables
        // while Next.js statically prerenders pages that include this button.
        const supabase = createClient();
        await supabase.auth.signOut();
        router.push("/login");
        router.refresh();
    }

    return (
        <button
            onClick={logout}
            className="px-4 py-2 rounded-lg bg-gray-900 text-white"
        >
            Logout
        </button>
    );
}
