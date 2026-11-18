"use client";

import { useState } from "react";

// eksperyment z layoutem: stan w root layoucie przeżywa nawigację przez Link,
// ale ginie przy pełnym przeładowaniu strony
export default function LayoutCounter() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" className="button counter" onClick={() => setCount((c) => c + 1)}>
      Kliknięcia: {count}
    </button>
  );
}
