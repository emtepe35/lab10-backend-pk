"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { safeReturnPath } from "@/lib/return-path";

/** Logowanie przez GitHub; powrót na bieżącą (lub podaną) znaną ścieżkę aplikacji. */
export default function SignInButton({ returnTo, className = "button" }: { returnTo?: string; className?: string }) {
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.social({
      provider: "github",
      callbackURL: safeReturnPath(returnTo ?? pathname),
    });
    // przy sukcesie przeglądarka przechodzi do GitHuba; tu wracamy tylko przy błędzie
    if (error) {
      setError("Nie udało się rozpocząć logowania.");
      setPending(false);
    }
  }

  return (
    <span className="inline-flex flex-col">
      <button type="button" className={className} onClick={signIn} disabled={pending} aria-busy={pending}>
        {pending ? "Przekierowanie…" : "Zaloguj przez GitHub"}
      </button>
      {error && (
        <span role="alert" className="text-sm text-red-700">
          {error}
        </span>
      )}
    </span>
  );
}
