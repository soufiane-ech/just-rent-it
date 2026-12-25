# Deployment (production)

Target for launch: **one small Linux VPS** (Ubuntu 24.04 LTS) running PostgreSQL 17, the Next.js
standalone server behind Caddy (automatic HTTPS), a systemd timer for maintenance, and encrypted
off-site backups. Budget goal: 100–300 MAD/month. Nothing has been purchased or deployed: every
step below must be done by the founders (or with their explicit approval).

> **Data protection (Law 09-08):** hosting personal data outside Morocco is a cross-border transfer
> that requires a CNDP declaration/authorisation. Decide with the lawyer between an EU VPS (cheaper,
> authorisation needed) and a Moroccan host (higher cost). The steps below are identical for both.

## 1. Estimated monthly costs (to verify at purchase time; 1 € ≈ 10.8 MAD)

| Item | Suggested option | Estimate |
| --- | --- | --- |
| VPS 2 vCPU / 4 GB RAM / 40 GB SSD | Hetzner CX22-class, OVH VPS, Contabo (EU) — or a Moroccan VPS | 50–90 MAD (EU) · 150–300 MAD (Morocco) |
| Off-site backups (a few GB) | Backblaze B2 or Cloudflare R2 (free tier 10 GB) | 0–10 MAD |
| Domain | `.ma` (Moroccan registrar) or `.com` | 10–25 MAD (yearly fee / 12) |
| Transactional email | Brevo free plan (300 emails/day) or similar | 0 MAD at launch |
| TLS certificates | Let's Encrypt via Caddy | 0 MAD |
| CDN / DDoS (optional) | Cloudflare free plan | 0 MAD |
| **Total** | | **≈ 70–130 MAD (EU)**, ≈ 170–330 MAD (Moroccan VPS) |

Scale-up path: move media to S3-compatible storage (`STORAGE_DRIVER=s3`), then the database to a
separate server or managed PostgreSQL.

## 2. Server preparation

```bash
# as root
apt update && apt -y upgrade
adduser --system --group --home /srv/jri jri
apt -y install curl git ufw unattended-upgrades
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable
# Node.js 24 (NodeSource) and PostgreSQL 17 (PGDG)
curl -fsSL https://deb.nodesource.com/setup_24.x | bash - && apt -y install nodejs
install -d /usr/share/postgresql-common/pgdg
curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt noble-pgdg main" > /etc/apt/sources.list.d/pgdg.list
apt update && apt -y install postgresql-17
# Caddy: https://caddyserver.com/docs/install#debian-ubuntu-raspbian
```

PostgreSQL listens on localhost only (default) with `scram-sha-256`. Set a strong password for the
`postgres` superuser (`sudo -u postgres psql -c "\password postgres"`) and keep it outside the app.

## 3. Database

```bash
cd /srv/jri/app            # after step 4's git clone
BOOTSTRAP_SUPERUSER_URL='postgres://postgres:<superuser-pw>@127.0.0.1:5432/postgres' \
BOOTSTRAP_DB=jri_prod \
JRI_OWNER_PASSWORD="$(openssl rand -hex 24)" JRI_APP_PASSWORD="$(openssl rand -hex 24)" \
npm run db:bootstrap       # note both passwords for the env file below
```

## 4. Application

```bash
sudo -u jri git clone <repository-url> /srv/jri/app
install -d -o jri -g jri -m 750 /srv/jri/storage
install -d -m 750 /etc/jri && cp /srv/jri/app/.env.example /etc/jri/jri.env
chown root:jri /etc/jri/jri.env && chmod 640 /etc/jri/jri.env   # readable by the service only
```

Edit `/etc/jri/jri.env` (production values, all secrets unique and random):

```
NODE_ENV=production
APP_URL=https://<your-domain>
DATABASE_URL=postgres://jri_app:<app-pw>@127.0.0.1:5432/jri_prod
DATABASE_MIGRATION_URL=postgres://jri_owner:<owner-pw>@127.0.0.1:5432/jri_prod
BETTER_AUTH_SECRET=<openssl rand -base64 48>
FILE_SIGNING_SECRET=<openssl rand -base64 48>
ANALYTICS_SALT=<openssl rand -base64 24>
CRON_SECRET=<openssl rand -hex 32>
STORAGE_DRIVER=local
STORAGE_LOCAL_DIR=/srv/jri/storage
SMTP_HOST=... SMTP_PORT=587 SMTP_USER=... SMTP_PASSWORD=... EMAIL_FROM="Just Rent It <no-reply@your-domain>"
FEATURE_MONETIZATION=false
JRI_ALLOW_INDEXING=false        # set to true only when the public site is ready to be indexed
```

Never set `JRI_ALLOW_HTTP`, `JRI_ALLOW_DEV_MAIL`, `JRI_ALLOW_DEMO_SEED` or `SEED_DEMO_PASSWORD` in
production. `NEXT_PUBLIC_MEDIA_BASE_URL` is inlined at **build** time: set it before building if
`STORAGE_DRIVER=s3`. Configure SPF, DKIM and DMARC for the sending domain at your SMTP provider.

Build and initialise (as `jri`, with the env file loaded):

```bash
cd /srv/jri/app
set -a; . /etc/jri/jri.env; set +a
npm ci
npm run build                 # needs internet (fonts) and ~2 GB RAM; add swap on small VPS
npm run db:migrate
npm run db:seed:reference     # cities, categories, attributes, default plan (idempotent)
```

## 5. Services

`/etc/systemd/system/jri.service`

```ini
[Unit]
Description=Just Rent It
After=network.target postgresql.service

[Service]
User=jri
Group=jri
WorkingDirectory=/srv/jri/app
EnvironmentFile=/etc/jri/jri.env
Environment=PORT=3000 HOSTNAME=127.0.0.1
ExecStart=/usr/bin/node scripts/start-standalone.mjs
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/srv/jri/storage /srv/jri/app/.next

[Install]
WantedBy=multi-user.target
```

`scripts/start-standalone.mjs` copies `.next/static` (and `public/`) next to
`.next/standalone/server.js` and starts it — the standalone output does not include them.

Maintenance timer (expires stale requests/quotes, reminders, email outbox retries, retention):

`/etc/systemd/system/jri-cron.service`

```ini
[Unit]
Description=Just Rent It maintenance
[Service]
Type=oneshot
User=jri
EnvironmentFile=/etc/jri/jri.env
ExecStart=/bin/sh -c 'curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:3000/api/cron'
```

`/etc/systemd/system/jri-cron.timer`

```ini
[Unit]
Description=Run Just Rent It maintenance every 10 minutes
[Timer]
OnCalendar=*:0/10
Persistent=true
[Install]
WantedBy=timers.target
```

```bash
systemctl daemon-reload && systemctl enable --now jri.service jri-cron.timer
curl -fsS http://127.0.0.1:3000/api/health    # {"status":"ok"}
```

## 6. Caddy (HTTPS + real client IP)

`/etc/caddy/Caddyfile`

```
your-domain.ma, www.your-domain.ma {
	encode zstd gzip
	request_body {
		max_size 13MB
	}
	reverse_proxy 127.0.0.1:3000 {
		# MANDATORY: overwrite X-Real-IP with the TCP peer address. Rate limiting relies on it.
		header_up X-Real-IP {remote_host}
	}
}
```

If Cloudflare is put in front, configure Caddy `trusted_proxies` with Cloudflare ranges and use
`header_up X-Real-IP {client_ip}` instead; otherwise every visitor shares Cloudflare's IP.

## 7. First administrator

1. Sign up on the site with the founder's email and confirm it.
2. On the server: `set -a; . /etc/jri/jri.env; set +a; npm run admin:grant -- founder@example.com`.
3. Sign in, enable two-step verification in **Account → Security** (required for `/admin`).

## 8. Backups and restore

Nightly at 02:30 (systemd timer or root crontab), encrypted, off-site, e.g. with restic to Backblaze
B2 / Cloudflare R2:

```bash
pg_dump -Fc -d "$DATABASE_MIGRATION_URL" -f /var/backups/jri/db-$(date +%F).dump
restic -r s3:<endpoint>/<bucket> backup /var/backups/jri /srv/jri/storage
restic forget --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune
find /var/backups/jri -name 'db-*.dump' -mtime +3 -delete
```

Keep the restic password and `/etc/jri/jri.env` in the founders' password manager (two people).
**Restore test (before launch, then quarterly):** restore the dump into a scratch database with
`pg_restore -d <scratch-db> db-YYYY-MM-DD.dump`, restore `storage/`, start the app against it and sign in.

## 9. Updating

```bash
cd /srv/jri/app && sudo -u jri git pull
set -a; . /etc/jri/jri.env; set +a
npm ci && npm run build
# backup first (section 8), then:
npm run db:migrate && systemctl restart jri
curl -fsS https://your-domain.ma/api/health
```

Rollback: `git checkout <previous-tag>`, rebuild, restart; restore the pre-migration dump only if a
migration must be undone (migrations are forward-only).

## 10. Monitoring

- `journalctl -u jri -f` (JSON logs; errors have `"level":"error"`, with a digest shown to users as `ref`).
- If the log shows `[Better Auth]: Rate limiting could not determine a client IP`, Caddy is not
  setting `X-Real-IP` (section 6): fix it, otherwise per-IP limits collapse into one shared bucket.
- External uptime check on `/api/health` (e.g. a free UptimeRobot monitor) with email alerts.
- Disk usage alerts (`/srv/jri/storage`, PostgreSQL), unattended security upgrades enabled.

## Integrations not configured / not tested

| Integration | Status |
| --- | --- |
| SMTP provider | Code ready (nodemailer). Not tested with a real provider: development uses the file outbox. |
| Google sign-in | Code ready; needs `GOOGLE_CLIENT_ID/SECRET` and redirect URI `https://<domain>/api/auth/callback/google`. Not tested. |
| S3-compatible storage | Driver implemented; not tested against a real bucket. |
| Backups (restic/B2/R2) | Documented procedure only. |
| Payments / subscription billing | Not in V1 (`FEATURE_MONETIZATION=false`). |
| CI (GitHub Actions) | Workflow written (`.github/workflows/ci.yml`); not run yet (no remote repository). |
