"use client";

import { useEffect } from "react";

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <>
      <h1>Coś poszło nie tak</h1>
      <p>Nie udało się wyświetlić strony. Spróbuj ponownie za chwilę.</p>
      <button type="button" className="button" onClick={() => retry()}>
        Spróbuj ponownie
      </button>
    </>
  );
}
