import SignInButton from "./SignInButton";

/** Czytelny widok dla chronionej strony bez sesji (zamiast danych). */
export default function LoginRequired({ title, text, returnTo }: { title: string; text: string; returnTo: string }) {
  return (
    <>
      <h1>{title}</h1>
      <div className="notice">
        <p>{text}</p>
        <SignInButton returnTo={returnTo} />
      </div>
    </>
  );
}
