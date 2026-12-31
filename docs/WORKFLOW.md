# MIG BIZCON 2027: Project Workflow Guide

Live site: https://bizcon.migindia.org
Repo: github.com/nemizx/bizcon2027 (branch `main`)

---

## 1. What this project is

One Node app that serves both the API and the website.

| Layer | Tech |
|---|---|
| Frontend | React 19 + Vite 8 + Tailwind (`src/`) |
| Backend | Express, run with `tsx` (`server.ts`, `server/`) |
| Database | SQLite via better-sqlite3 (`bizcon2027.db`, WAL mode, gitignored) |
| Payments | CCAvenue (non-seamless gateway) |
| Email | SMTP over TLS (Gmail) |
| Passes | Server-side canvas rendering (`@napi-rs/canvas`) to PNG, JPEG and PDF |
| Sheet sync | Google Apps Script pulling a token-protected JSON feed |
| Hosting | AWS EC2 (Ubuntu): pm2 + nginx + Let's Encrypt, DNS on Cloudflare |

In production the Express server serves the built frontend from `dist/` and the API from the same process, on port 3050 behind nginx.

---

## 2. Folder map

| Path | Purpose |
|---|---|
| `server.ts` | Whole backend: DB schema, API routes, payments, emails, admin, sheet feed |
| `server/passRenderer.ts` | Renders entry pass as PNG/JPEG/PDF on the server |
| `src/App.tsx` | Public site, routing by URL (`/awards`, `/calendar`, `/ventures-mentors`, `/mypass`, `/group-portal`, `/admin`) |
| `src/components/` | Pages and modals (registration wizard, ticket modal, admin dashboard, group booking, staff scanner, etc.) |
| `src/utils/badgeCanvasRenderer.ts` | Pass drawing code shared by browser and server |
| `templates/` | HTML email templates |
| `assets/fonts/` | Fonts used for server-side pass rendering |
| `public/assets/` | Images, sponsor and speaker logos |
| `docs/google-sheet-sync.gs` | Apps Script copy (must be pasted into the sheet by hand) |
| `deploy/deploy.sh` | Script that runs on the server at each deploy |
| `.github/workflows/deploy.yml` | GitHub Actions auto-deploy |
| `ecosystem.config.cjs` | pm2 config (app `bizcon2027`, PORT 3050) |

---

## 3. Local development

```bash
git pull                 # always first
npm ci                   # first time, or when package-lock.json changed
npm run dev              # tsx server.ts, serves API and frontend
npm run build            # vite build; MUST pass before you push
```

- If `better-sqlite3` fails to build on Windows: `npm rebuild better-sqlite3`.
- Local `.env` is not in git. Without payment, SMTP and sheet keys, those features stay off locally.
- `npm run lint` (`tsc --noEmit`) currently reports old type errors. They do not block the build, so don't use it as a pass/fail gate.

---

## 4. Daily git workflow

```
git pull  ->  edit  ->  npm run build  ->  git add / commit  ->  git pull  ->  git push
```

1. **Pull before you start** and again before you push. Two people editing `server.ts` or `AttendeeTicketModal.tsx` from stale copies has already caused a lost fix and a broken build.
2. **Run `npm run build` locally** before every push. A build error here means the deploy will fail too.
3. Commit with a clear message (`fix: ...`, `feat: ...`).
4. Push to `main`. That triggers the deploy (section 5).

Rules:
- Never commit `.env`, `*.db*`, `*.pem` or `*.key` (already in `.gitignore`).
- Don't force-push `main`.

---

## 5. Auto-deploy (push to `main` goes live)

```
git push  ->  GitHub Actions "Deploy to EC2"  ->  SSH into server  ->  deploy/deploy.sh
```

`deploy.sh` does, in order:
1. `git fetch` and reset the server copy to `origin/main`
2. `npm ci`
3. `npm run build`
4. `pm2 startOrReload ecosystem.config.cjs` then `pm2 save`

Takes about 25 seconds. Repo secrets: `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`.

**Checking a deploy:** GitHub, Actions tab, "Deploy to EC2". Green means live.

**If a deploy fails:** open the run, read "SSH deploy" logs. The build runs before the pm2 reload, so a failed build leaves the **previous version running**. Fix the error, push again.

---

## 6. Server layout (shared EC2: do not disturb other apps)

The server also hosts other projects (for example pm2 app `kb` on port 4001 with its own nginx site). Rules:

- Only touch the `bizcon2027` pm2 app, `~/apps/bizcon2027`, and the `bizcon` nginx site.
- Never run `pm2 restart all`, `pm2 delete all`, or edit other nginx sites.
- Always test nginx before reload: `sudo nginx -t && sudo systemctl reload nginx`.

Server-only config lives in `~/apps/bizcon2027/.env` (not in git):

| Variable | Used for |
|---|---|
| `APP_URL` | Links in emails and pass links |
| `CCAVENUE_*` | Merchant id, access code, working key, gateway URLs |
| `ADMIN_PASSCODE` | Admin login |
| `SHEET_SYNC_TOKEN` | Protects the sheet feed endpoint |
| `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Outgoing email |
| `MSG91_*`, Gemini key | Not set yet |

After editing `.env`: `pm2 reload bizcon2027 --update-env`.

Useful server commands:
```bash
pm2 status
pm2 logs bizcon2027 --lines 100
```

The production database `bizcon2027.db` lives only on the server. There is no automatic backup yet.

---

## 7. Business flow: registration to entry

```
Register (wizard)  ->  Pay on CCAvenue  ->  Payment confirmed  ->  Pass issued
                                                       |-> Email with PDF pass attached
                                                       |-> Pass downloadable in "My Pass" login
                                                       |-> Row added to Google Sheet
```

1. **Registration wizard** (`RegistrationWizardModal.tsx`): details, category, referral or MIG member number, stay add-on, GST summary. Pass price is ₹3,000 for MIG members and ₹6,000 for others, plus 18% GST.
2. **Payment:** redirect to CCAvenue. On success the server marks the registration `CONFIRMED` and `PAID`.
3. **Pass:** issued only after payment. Unpaid users get a "registration received" email without a pass.
4. **Email:** confirmation email with PDF attached (`MIG_BIZCON_2027_<regno>_Pass.pdf`).
5. **My Pass portal:** attendee signs in (email plus registration number or mobile, or email OTP) and can download the pass.
6. **Group booking:** group portal and checkout link for 20+ members (tier discounts).
7. **Entry day:** staff open `/?admin=1`, use the check-in scanner (`StaffCheckInScanner.tsx`) to scan the pass QR. The QR holds an opaque token, not personal data. Roles: SUPER_ADMIN, REGISTRATION_ADMIN, EVENT_STAFF.

Admin dashboard: `/admin`, signed in with `ADMIN_PASSCODE`. Manages registrations, categories and prices, members directory, exports, resend email, manual confirm, settings and content.

---

## 8. Google Sheet sync

- Source of truth is the **production database**. The sheet is a read-only mirror. Sheet edits never flow back.
- Feed endpoint: `GET /api/integrations/sheet/members`, with header `x-sync-token`.
- Apps Script (`docs/google-sheet-sync.gs`) runs `syncMembers` on a 5-minute trigger and rewrites two tabs:
  - **Members:** all MIG members, pass status and pass link
  - **Registrations:** paid registrations only, oldest first (sorted in the script itself)
- Anything typed into those two tabs is wiped at the next sync. Use another tab for notes.
- **Changing the script in git does not update the sheet.** Paste the new code into Extensions, Apps Script, then run `syncMembers` once. Keep `API_URL` and `SHEET_ID`; the token is in script property `SYNC_TOKEN`.

---

## 9. Common tasks

| Task | How |
|---|---|
| Change a text or price on the site | Edit in `src/`, build, push |
| Change a pass price or category | Admin dashboard, Categories (DB), or code defaults in `RegistrationWizardModal.tsx` and `App.tsx` (the T&C price list is hard-coded) |
| Change email wording | `templates/*.html` or the email strings in `server.ts` |
| Resend a pass email | Admin dashboard, registration, Resend email |
| Add a sponsor or speaker logo | Put the file in `public/assets/...`, reference it in `src/App.tsx` |
| Test a pass link | `https://bizcon.migindia.org/api/tickets/<token>/pass.png` (403 unless paid) |
| Roll back a bad release | `git revert <commit>` and push (do not rewrite history) |

---

## 10. Pre-push checklist

- [ ] `git pull` done, no conflicts left
- [ ] `npm run build` passes
- [ ] No secrets, `.env`, `.db` or `.pem` files staged (`git status`)
- [ ] If the sheet script changed, plan to paste it into Apps Script
- [ ] After push: Actions run is green, then spot-check the live page

---

## 11. Known gaps and to-dos

- No automated backup for the production SQLite DB (suggest a daily copy to S3 or a local dump).
- MSG91 (SMS/OTP) and Gemini keys not configured on the server.
- `tsc --noEmit` has existing type errors.
- No automated tests or pre-push build check. A CI build step on pull requests would catch broken builds before they hit `main`.
- `server.ts` is one very large file (7,000+ lines), which makes merge conflicts likely. Splitting it into route modules would help.
