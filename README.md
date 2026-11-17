# OpenDamoa

Node.js 24 LTS npm workspaces: Next.js frontend, NestJS API, and MySQL 8.4 with Kysely/mysql2. The local database schema and admin authentication foundation are initialized. Social OAuth requires provider configuration; production signup remains disabled until approved policy documents are published.

## Local development

Run `npm install`, then `npm run dev:web` and `npm run dev:api` in separate terminals. Web: http://localhost:81. API health: http://localhost:3001/health.

Copy `apps/api/.env.example` to `apps/api/.env` and set the local OpenDamoa MySQL connection values. This file is ignored by Git. The API checks database connectivity at startup; in development, `http://localhost:3001/health/db` runs a read-only connection check. The endpoint returns 404 in production.

Build independently with `npm run build:web` and `npm run build:api`. Type check with `npm run check:web` and `npm run check:api`.

## Local administrator

The admin screen is at `http://localhost:81/odadmin`. The API accepts admin writes only with an active administrator session. To create the first local admin, explicitly set `BOOTSTRAP_ADMIN_LOGIN_ID`, `BOOTSTRAP_ADMIN_EMAIL`, and `BOOTSTRAP_ADMIN_PASSWORD` (8–20 characters) in the current shell, then run `node --env-file=apps/api/.env apps/api/scripts/bootstrap-admin.mjs`. Login IDs are 4–40 characters, start with a letter, and contain only letters, digits, and underscores; they are stored lowercase. Remove those shell variables immediately afterward. Do not put these values in tracked files, command arguments, or shell history. The script refuses a nonlocal database target and an existing login ID or email. No admin account is created automatically.

The local database has migrations through `011_signup_email_verifications.sql`. Admin APIs are under `/admin/auth`, `/admin/categories`, and `/admin/businesses`. Browser requests must come from the configured web origin. Production deployment requires HTTPS for Secure cookies.

The public footer reads business details from `apps/web/src/config/businessInfo.ts`. Fill in verified company and contact information there before launch. `/privacy` and `/terms` currently display preparation notices until approved policy text is available.

General signup is at `/signup`; business signup is at `/signup/business`. For local signup testing before reviewed legal documents are published, set `LOCAL_DRAFT_SIGNUP_ENABLED=true` only in the ignored `apps/api/.env`, with a local `opendamoa` database and nonproduction `NODE_ENV`. The signup forms label these consents as local draft tests. Email verification, required consent checkboxes, and business certificate validation still apply. Never enable this flag for production. The reviewed legal text can later replace the `null` entries in `apps/web/src/config/legalDocuments.ts`; `/terms`, `/privacy`, and inline agreement panels then share that source. Before production signup, publish the actual documents, set their policy version variables, set `LEGAL_DOCUMENTS_PUBLISHED=true` (and `BUSINESS_PRIVACY_DOCUMENT_PUBLISHED=true` for business signup), and explicitly enable each signup type. Business registration applications stay pending until an administrator approves and links a business. Administrators review applications under `/odadmin`. Legacy sign-shop inspection uses the ignored API environment; source inspection is read only.

For Kakao/Naver login, configure the provider client IDs and secrets plus `SOCIAL_API_ORIGIN` in the ignored API environment file; register `${SOCIAL_API_ORIGIN}/account/social/kakao/callback` and `${SOCIAL_API_ORIGIN}/account/social/naver/callback` with the providers. The public login buttons become available only when their provider configuration is present. Social onboarding remains blocked until reviewed `/terms` and `/privacy` content is published and the social signup and legal publication flags are enabled; the local draft exception does not apply to social signup. Existing-account linking requires a verified provider identity, a local account session, and explicit confirmation.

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

