import Link from "next/link";

/** Requests outside any locale segment fall back to a minimal page (the proxy normally redirects). */
export default function RootNotFound() {
  return (
    <html lang="fr">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 48 }}>
        <h1>404</h1>
        <p><Link href="/fr">Just Rent It</Link></p>
      </body>
    </html>
  );
}
