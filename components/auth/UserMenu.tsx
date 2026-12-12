import { getCurrentUserView } from "@/lib/session";
import SignInButton from "./SignInButton";
import SignOutButton from "./SignOutButton";

/** Stan logowania z sesji serwera; do klienta trafia tylko nazwa użytkownika. */
export default async function UserMenu() {
  const user = await getCurrentUserView();
  return (
    <div className="flex items-center gap-2">
      {user ? (
        <>
          <span className="text-sm">
            Zalogowano: <strong>{user.name}</strong>
          </span>
          <SignOutButton />
        </>
      ) : (
        <SignInButton />
      )}
    </div>
  );
}
