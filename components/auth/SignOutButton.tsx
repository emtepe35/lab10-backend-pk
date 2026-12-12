"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

/** Wylogowanie unieważnia bieżącą sesję w bazie; router.refresh() renderuje nawigację i widoki od nowa na serwerze. */
export default function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await authClient.signOut();
    router.refresh();
    setPending(false);
  }

  return (
    <button type="button" className="button" onClick={signOut} disabled={pending} aria-busy={pending}>
      {pending ? "Wylogowywanie…" : "Wyloguj"}
    </button>
  );
}
