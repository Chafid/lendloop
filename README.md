# LendLoop — Neighborhood Tool-Lending Board

LendLoop is a full-stack neighborhood tool-lending platform built with **Next.js (App Router)**, **Clerk**, **Convex**, and **n8n + Mailpit**. Neighbors can list household tools, browse and filter the public lending board, submit date-bounded borrow requests, approve or decline incoming requests, and receive automated email notifications and overdue return reminders.

---

## Core Features

- **Public Tool-Lending Board (`/`):** Real-time search across tool names, descriptions, and owners, category filtering, an "Available now only" toggle, Verified **Trusted Lender** badges, and an inline borrow-request date picker.
- **Role-Aware Neighbor Dashboard (`/dashboard`):**
  - **My Tools:** Create new tool listings, toggle availability, or delete unloaned items.
  - **Incoming Requests:** Approve or decline pending neighbor requests and mark active loans as returned.
  - **My Borrowings:** Track active, pending, declined, and returned loans with live `OVERDUE` indicators.
  - **Admin Moderation (`role: "admin"`):** Manage member **Trusted Lender** badges, moderate platform-wide tool listings, force-return active loans, inspect the n8n automation audit log, and manually trigger overdue reminder sweeps.
- **Defense-in-Depth RBAC & Duplicate Prevention:** Route protection in Next.js middleware paired with server-side Convex guards (`requireUser`, `requireOwnerOrAdmin`, `requireAdmin`) and unique email enforcement on user sync.
- **Event-Driven & Scheduled Automation:** Convex schedules outbound webhooks to **n8n** on new borrow requests and runs a daily cron sweep (`01:00 UTC`) for overdue loans. n8n dispatches emails to **Mailpit** and posts idempotent delivery confirmations back to Convex's HTTP router (`/webhooks/n8n-callback`).

---

## Tech Stack & Data Flow

- **Frontend:** Next.js (App Router, TypeScript, Tailwind CSS)
- **Authentication:** Clerk (`@clerk/nextjs`) issuing OIDC JWTs (`aud: "convex"`) verified directly by Convex
- **Backend & Database:** Convex (queries, mutations, scheduled internal actions, HTTP actions, cron jobs)
- **Automation & Local SMTP:** Docker Compose running `n8nio/n8n` (port `5678`) and `axllent/mailpit` (SMTP `1025`, Web UI `8025`)

### Automation Lifecycle

1. **Borrow Request:** Borrower submits dates via `loans:requestBorrow` → Convex inserts a `pending` loan and schedules `internal.automation.notifyBorrowRequest` → n8n verifies `x-webhook-secret`, sends an email to the lender via Mailpit, and calls `POST /webhooks/n8n-callback` → Convex records the event in `automationLogs` using an idempotency key.
2. **Overdue Reminder:** Daily cron (`convex/crons.ts`) or admin sweep triggers `internal.automation.checkOverdueLoans` → Convex queries approved loans where `endDate < today` and `lastReminderAt` is older than 24 hours → n8n emails the borrower via Mailpit and records the callback in Convex.

---

## Database Schema (`convex/schema.ts`)

| Table | Key Fields | Indexes |
| :--- | :--- | :--- |
| `users` | `clerkId`, `email`, `name`, `role` (`user` \| `admin`), `isTrustedLender` | `by_clerk_id`, `by_email` |
| `tools` | `ownerId`, `name`, `category`, `condition`, `description`, `isAvailable` | `by_owner`, `by_category` |
| `loans` | `toolId`, `lenderId`, `borrowerId`, `startDate`, `endDate`, `status`, `lastReminderAt` | `by_tool`, `by_lender`, `by_borrower`, `by_status` |
| `automationLogs` | `loanId`, `idempotencyKey`, `type`, `message`, `createdAt` | `by_loan`, `by_idempotency_key` |

---

## Local Setup Guide

### 1. Prerequisites
- Node.js 20+ and npm
- Docker & Docker Compose
- A free [Clerk](https://clerk.com) development application

### 2. Configure Clerk JWT Template
1. In your Clerk Dashboard, open **Configure → JWT Templates** and create a template named exact lowercase **`convex`**.
2. Set the **Claims** JSON to include the `"convex"` audience and user profile fields:
   ```json
   {
     "aud": "convex",
     "email": "{{user.primary_email_address}}",
     "name": "{{user.full_name}}"
   }
   ```
   Copy your Publishable Key, Secret Key, and the template Issuer URL (https://...clerk.accounts.dev).

### 3. Configure Environment Variables
1. Copy .env.example to .env.local and fill in your Clerk keys and a generated 64-character hex N8N_WEBHOOK_SECRET (openssl rand -hex 32):   
    ```bash
    cp .env.example .env.local
    ```
2. Create .env for Docker Compose with your webhook secret and Docker-reachable Convex site URL:
    ```bash
    cat <<'EOF' > .env
    N8N_WEBHOOK_SECRET=your_same_64_char_hex_secret
    CONVEX_SITE_URL=[http://host.docker.internal:3211](http://host.docker.internal:3211)
    EOF
    ```

### 4. Start Services
1. Start n8n and Mailpit:
    ```bash
    docker compose up -d
    ```
2. Initialize and start local Convex (Terminal 1):
    ```bash
    npm install
    npx convex deployment select local
    npx convex dev
    ```
3. Register Convex backend secrets (Terminal 2):
    ```bash
    source .env.local
    npx convex env set CLERK_JWT_ISSUER_DOMAIN "$CLERK_JWT_ISSUER_DOMAIN"
    npx convex env set N8N_WEBHOOK_SECRET "$N8N_WEBHOOK_SECRET"
    npx convex env set N8N_WEBHOOK_URL "[http://127.0.0.1:5678/webhook/lendloop-request](http://127.0.0.1:5678/webhook/lendloop-request)"
    ```
4. Start Next.js (Terminal 2):
    ```bash
    npm run dev
    ```

### 5. Import & Activate the n8n Workflow
1. Open n8n at http://localhost:5678 and import n8n/lendloop-workflow.json.
2. Open the Send Email via Mailpit node and attach an SMTP credential pointing to Host lendloop-mailpit, Port 1025, SSL/TLS disabled, and empty credentials.
3. Toggle the workflow to Active / Published.

## Verification & Demo Walkthrough

1. Create an Admin Account & Seed Demo Data:
    - Sign up at http://localhost:3000/sign-up (e.g., admin+clerk_test@example.com with verification code 424242).
    - Promote your account and seed sample tools and an overdue loan:
        ```bash
        npx convex run users:promoteByEmail '{"email":"admin+clerk_test@example.com"}'
        npx convex run seed:seedDemoData
        ```
2. Test Borrow Request & Email Delivery:
    - On http://localhost:3000, request to borrow any available tool owned by Budi Santoso (Neighbor).
    - Open Mailpit at http://localhost:8025 to verify the lender notification email, and inspect Dashboard → Admin Moderation → Recent n8n Automation Logs to confirm the idempotent callback was logged.
3. Test Overdue Reminder Sweep:
    - In Dashboard → Admin Moderation, click Run Overdue Reminder Sweep Now.
    - Confirm Mailpit (http://localhost:8025) receives the overdue return reminder for the seeded extension ladder loan, and verify clicking the sweep button a second time does not send duplicate emails within 24 hours.
4. Test RBAC & Duplicate Email Guard:
    - Attempt to register a new account using an already-seeded email (neighbor+clerk_test@example.com); confirm LendLoop rejects the duplicate registration and redirects to /sign-in?error=duplicate_email.
    - Non-admin accounts cannot see the Admin Moderation tab, and direct calls to users:toggleTrustedLender or loans:listAllAdmin throw ConvexError: Forbidden: admin role required.

## Project Structure

```Plaintext
lendloop/
├── app/
│   ├── dashboard/page.tsx          # Role-aware dashboard (tools, requests, borrowings, admin)
│   ├── sign-in/[[...sign-in]]/     # Clerk sign-in page + duplicate email rejection banner
│   ├── sign-up/[[...sign-up]]/     # Clerk sign-up page
│   ├── layout.tsx                  # Root layout with ConvexClientProvider
│   └── page.tsx                    # Public neighborhood tool-lending board
├── components/
│   └── ConvexClientProvider.tsx    # Clerk + Convex provider & user profile sync
├── convex/
│   ├── lib/auth.ts                 # Server-side RBAC helpers (requireUser, requireAdmin, requireOwnerOrAdmin)
│   ├── auth.config.ts              # Clerk OIDC JWT provider configuration
│   ├── automation.ts               # Outbound webhook actions, overdue sweep, idempotent logging
│   ├── crons.ts                    # Daily scheduled overdue loan check
│   ├── http.ts                     # HTTP router for verified n8n webhook callbacks
│   ├── loans.ts                    # Loan state machine & queries
│   ├── schema.ts                   # Convex database schema & indexes
│   ├── seed.ts                     # Idempotent demo data seeder
│   └── users.ts                    # User upsert, unique-email check, and admin role management
├── docs/
│   └── INTERVIEW_GUIDE.md          # Architectural rationale & interview defense notes
├── n8n/
│   └── lendloop-workflow.json      # Importable n8n webhook + Mailpit + callback workflow
├── docker-compose.yml              # Local n8n and Mailpit containers
├── middleware.ts                   # Clerk route protection for /dashboard
└── .env.example                    # Environment variable template
```
    
## Security & Data-Minimization Rationale

- **Defense-in-Depth RBAC:** Next.js `middleware.ts` protects `/dashboard(.*)` at the edge, while every Convex query and mutation enforces authorization server-side via `requireUser`, `requireOwnerOrAdmin`, and `requireAdmin` (`convex/lib/auth.ts`). Privilege promotion (`users:promoteByEmail`) is restricted to an `internalMutation` so it cannot be invoked from client browsers.
- **Data Minimization:** LendLoop stores only the minimum attributes required to coordinate tool loans (`clerkId`, `email`, `name`, `role`, and `isTrustedLender`). Passwords, session tokens, and MFA factors remain isolated inside Clerk, and public tool queries (`tools:listPublic`) expose only the owner's display name and trusted status—never their email address—until a borrow request is active between borrower and lender.
- **Webhook & Callback Integrity:** Outbound Convex-to-n8n requests and inbound n8n-to-Convex callbacks (`/webhooks/n8n-callback`) authenticate via a shared `x-webhook-secret` header and deduplicate events using deterministic `idempotencyKey` values indexed in `automationLogs`.

---

## Production Deployment Strategy

1. **Frontend & Auth:** Deploy the Next.js App Router frontend to **Vercel**, switching Clerk from development keys (`pk_test_...`) to production keys (`pk_live_...`) with a custom domain and production `convex` JWT template.
2. **Backend & Scheduled Jobs:** Promote the Convex deployment from local to **Convex Cloud** (`npx convex deploy`), setting production `CLERK_JWT_ISSUER_DOMAIN`, `N8N_WEBHOOK_URL`, and `N8N_WEBHOOK_SECRET` environment variables so queries, mutations, HTTP callbacks, and the daily overdue cron run with managed high availability.
3. **Automation & Transactional Email:** Host **n8n** on a dedicated container service (such as Railway, Render, or a hardened VPS behind TLS) with encrypted credential storage, and replace local Mailpit SMTP with a production transactional email provider (such as Resend, Postmark, or Amazon SES) with SPF/DKIM domain verification.
