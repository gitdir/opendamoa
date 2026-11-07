# OpenDamoa

Node.js 24 LTS npm workspaces: Next.js frontend, NestJS API, and MySQL 8.4 with Kysely/mysql2. The local database schema and admin authentication foundation are initialized. Social OAuth requires provider configuration; new signup remains disabled until approved policy documents are published.

## Local development

Run `npm install`, then `npm run dev:web` and `npm run dev:api` in separate terminals. Web: http://localhost:81. API health: http://localhost:3001/health.

Copy `apps/api/.env.example` to `apps/api/.env` and set the local OpenDamoa MySQL connection values. This file is ignored by Git. The API checks database connectivity at startup; in development, `http://localhost:3001/health/db` runs a read-only connection check. The endpoint returns 404 in production.

Build independently with `npm run build:web` and `npm run build:api`. Type check with `npm run check:web` and `npm run check:api`.

## Local administrator

The admin screen is at `http://localhost:81/odadmin`. The API accepts admin writes only with an active administrator session. To create the first local admin, explicitly set `BOOTSTRAP_ADMIN_LOGIN_ID`, `BOOTSTRAP_ADMIN_EMAIL`, and `BOOTSTRAP_ADMIN_PASSWORD` (8–20 characters) in the current shell, then run `node --env-file=apps/api/.env apps/api/scripts/bootstrap-admin.mjs`. Login IDs are 4–40 characters, start with a letter, and contain only letters, digits, and underscores; they are stored lowercase. Remove those shell variables immediately afterward. Do not put these values in tracked files, command arguments, or shell history. The script refuses a nonlocal database target and an existing login ID or email. No admin account is created automatically.

The local database has migrations through `009_social_onboarding.sql`. Admin APIs are under `/admin/auth`, `/admin/categories`, and `/admin/businesses`. Browser requests must come from the configured web origin. Production deployment requires HTTPS for Secure cookies.

The public footer reads business details from `apps/web/src/config/businessInfo.ts`. Fill in verified company and contact information there before launch. `/privacy` and `/terms` currently display preparation notices until approved policy text is available.

General signup is prepared at `/signup`, but completion is disabled until approved policy documents exist. Members use the independent `/partner` workspace after login. Business registration applications stay pending until an administrator approves them. Administrators review applications and manage user links and portfolios under `/odadmin`. Legacy sign-shop inspection uses `migration/.env.example`; source inspection is read only, and actual import to the local database requires separate approval.

For Kakao/Naver login, configure the provider client IDs and secrets plus `SOCIAL_API_ORIGIN` in the ignored API environment file; register `${SOCIAL_API_ORIGIN}/account/social/kakao/callback` and `${SOCIAL_API_ORIGIN}/account/social/naver/callback` with the providers. The public login buttons become available only when their provider configuration is present. Until real `/terms` and `/privacy` content is published, social onboarding shows the policies as pending and cannot create an account. Only after the approved documents are available should `SOCIAL_SIGNUP_ENABLED=true` and the two policy version variables be configured. Existing-account linking requires a verified provider identity, a local account session, and explicit confirmation.

In PowerShell, use an interactive password prompt without putting the password in command history:

```powershell
$env:BOOTSTRAP_ADMIN_LOGIN_ID = Read-Host 'Admin login ID'
$env:BOOTSTRAP_ADMIN_EMAIL = Read-Host 'Admin email'
$adminPassword = Read-Host 'Admin password' -AsSecureString
$env:BOOTSTRAP_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $adminPassword).Password
node --env-file=apps/api/.env apps/api/scripts/bootstrap-admin.mjs
Remove-Item Env:BOOTSTRAP_ADMIN_LOGIN_ID, Env:BOOTSTRAP_ADMIN_EMAIL, Env:BOOTSTRAP_ADMIN_PASSWORD
```

The bootstrap script accepts only the configured local `opendamoa` database and refuses to run after any administrator exists.

