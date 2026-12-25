"use client";

/** Last-resort boundary (root layout failed): static, language-neutral, no details leaked. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="fr">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, background: "#F6F3EE", color: "#14231F" }}>
        <div style={{ textAlign: "center", padding: 24 }}>
          <h1>Une erreur est survenue · An error occurred · حدث خطأ</h1>
          <button type="button" onClick={reset} style={{ marginTop: 16, padding: "10px 20px", background: "#0F4C45", color: "#fff", border: 0, borderRadius: 8, cursor: "pointer" }}>
            Réessayer · Retry · إعادة المحاولة
          </button>
        </div>
      </body>
    </html>
  );
}
