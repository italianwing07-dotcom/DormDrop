"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { loginUrl } from "@/lib/login-destination";
import { useEffect, useState } from "react";
import { signOut } from "@/lib/supabase/auth";
import { getBrowserSupabaseClient } from "@/lib/supabase/browser-client";
import { buttonClass } from "@/components/ui";

export function LogoutButton() {
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    const supabase = getBrowserSupabaseClient();

    supabase.auth.getSession().then(({ data }) => {
      setEmail(data.session?.user.email ?? null);
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user.email ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await signOut();
      setEmail(null);
      router.replace("/login");
      router.refresh();
    } catch {
      window.alert("We could not sign you out. Check your connection and try again.");
    } finally {
      setIsLoggingOut(false);
    }
  }

  if (!email) {
    return (
      <Link className={buttonClass("primary", "sm", "shrink-0")} href={loginUrl(pathname)}>
        Log in
      </Link>
    );
  }

  return (
    <button
      aria-label={`Log out of ${email}`}
      className={buttonClass("secondary", "sm", "shrink-0")}
      disabled={isLoggingOut}
      onClick={handleLogout}
      type="button"
    >
      {isLoggingOut ? "Logging out" : "Log out"}
    </button>
  );
}
