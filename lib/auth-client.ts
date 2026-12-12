import { createAuthClient } from "better-auth/react";

// Klient logowania w przeglądarce (ta sama domena: /api/auth). Bez sekretów – tylko wywołania endpointów.
export const authClient = createAuthClient();
