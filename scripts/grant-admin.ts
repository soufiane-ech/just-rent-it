/**
 * The ONLY way to create (or remove) an administrator. There is deliberately no UI and no API for
 * this: it requires shell access to the server and the database credentials.
 *
 *   npm run admin:grant -- someone@example.com            grant the admin role
 *   npm run admin:grant -- someone@example.com --revoke   remove it
 *   add --test to target TEST_DATABASE_URL
 *
 * Requirements: the account must already exist, have a confirmed email and not be banned/deleted.
 * The person must then enable two-step verification before the admin area opens (enforced by
 * requireAdminPage / requireAdminForAction). All their sessions are revoked so the new role is
 * applied at next sign-in. The change is written to the append-only audit log.
 */
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

async function main() {
  const args = process.argv.slice(2);
  const email = args.find((a) => !a.startsWith("--"))?.trim().toLowerCase();
  const revoke = args.includes("--revoke");
  const url = args.includes("--test") ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Usage: npm run admin:grant -- <email> [--revoke] [--test]");
    process.exit(1);
  }
  if (!url) {
    console.error("DATABASE_URL is not set");
    process.exit(1);
  }
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql.begin(async (tx) => {
      const [u] = await tx<{ id: string; role: string; email_verified: boolean; banned: boolean | null; deleted_at: Date | null; two_factor_enabled: boolean | null }[]>`
        SELECT id, role, email_verified, banned, deleted_at, two_factor_enabled FROM users WHERE lower(email) = ${email} FOR UPDATE`;
      if (!u) throw new Error("No account with this email. The person must sign up first.");
      if (u.deleted_at || u.banned) throw new Error("This account is deleted or suspended.");
      if (!revoke && !u.email_verified) throw new Error("The email address is not confirmed yet.");
      const to = revoke ? "user" : "admin";
      if (u.role === to) {
        console.log(`Nothing to do: the account already has role "${to}".`);
        return;
      }
      await tx`UPDATE users SET role = ${to}, updated_at = now() WHERE id = ${u.id}`;
      await tx`DELETE FROM sessions WHERE user_id = ${u.id}`;
      await tx`
        INSERT INTO audit_logs (actor_id, actor_role, action, target_type, target_id, changes)
        VALUES (NULL, 'system', ${revoke ? "admin.revoke" : "admin.grant"}, 'user', ${u.id},
                ${tx.json({ role: { from: u.role, to }, via: "cli" })})`;
      console.log(`Role "${to}" applied. Sessions revoked.`);
      if (!revoke && !u.two_factor_enabled) {
        console.log("Reminder: two-step verification must be enabled in /account/security before the admin area opens.");
      }
    });
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
