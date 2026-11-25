"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

// <dialog> + showModal(): natywny focus trap, Esc i warstwa backdrop.
// Zamknięcie (Esc, przycisk, klik w tło) = router.back(); Wstecz/Dalej działają przez historię.
export default function Modal({ title, children }: { title: string; children: React.ReactNode }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const leaving = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement as HTMLElement | null; // element, który otworzył modal
    if (!dialog.open) dialog.showModal();
    return () => {
      // bez dialog.close(): zdarzenie close jest asynchroniczne i w Strict Mode (dev)
      // przyszłoby po ponownym otwarciu, wywołując router.back(); usunięcie z DOM i tak zamyka dialog
      if (opener?.isConnected) opener.focus(); // przywrócenie fokusu
    };
  }, []);

  function onClose() {
    if (leaving.current) return;
    leaving.current = true;
    router.back();
  }

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close(); // klik w tło
      }}
      className="m-auto w-[90vw] max-w-3xl rounded-lg p-4 backdrop:bg-black/60"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button type="button" className="button" onClick={() => ref.current?.close()}>
          Zamknij
        </button>
      </div>
      {children}
    </dialog>
  );
}
