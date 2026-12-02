# Nivara — Rental Property Management & Lease Workflow Platform

Nivara is a full-stack, multi-owner rental property management platform built with **Spring Boot 4.1.1 (Java 21)**, **PostgreSQL**, **Flyway**, and **React 19 + TypeScript + Vite + Tailwind CSS**.

It provides isolated multi-owner property portfolios, role-based workspaces, rental application and lease lifecycle management, automated rent billing and ledger tracking, payment gateway integration, maintenance workflows, and PDF lease document generation.

---

## Table of Contents

1. [System Architecture](#system-architecture)
2. [Role-Based Access Control & Onboarding](#role-based-access-control--onboarding)
3. [Core Modules](#core-modules)
4. [Project Structure](#project-structure)
5. [Local Development Setup](#local-development-setup)
6. [Environment Variables](#environment-variables)
7. [Key API Endpoints](#key-api-endpoints)
8. [Testing & Build](#testing--build)
9. [Deployment & Security Architecture](#deployment--security-architecture)

---

## System Architecture

Nivara follows a decoupled client–server architecture with a stateless REST API, database-backed role verification, and Flyway-managed schema migrations.

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 19 · TypeScript · Vite · Tailwind CSS)"]
        UI["Role-Aware Dashboards & Pages"]
        AuthCtx["AuthContext (JWT + Multi-Role State)"]
        ApiClient["Axios Client + 401 Session Interceptor"]
        UI --> AuthCtx --> ApiClient
    end

    subgraph Security["API Security & Cross-Cutting Layer"]
        CORS["CORS Filter (Strict Origin)"]
        RateLimit["AuthRateLimitFilter"]
        JWT["JwtAuthenticationFilter (JWT + Live DB Role Check)"]
        ErrHandler["GlobalExceptionHandler (Structured JSON, No Stack Traces)"]
    end

    subgraph Backend["Spring Boot 4.1.1 Modular Monolith (Java 21)"]
        AuthMod["auth · onboarding · invitation · user"]
        PropMod["property · application · lease · document"]
        FinMod["billing · reminder · report"]
        OpsMod["maintenance · notification · scheduler"]
    end

    subgraph External["External Integrations"]
        Google["Google OAuth 2.0 (ID Token Verification)"]
        Razorpay["Razorpay (Orders & Signed Webhooks)"]
        SMTP["SMTP Mailer (Verification & Password Reset)"]
        Geo["Geocoding Service"]
    end

    subgraph Data["Persistence & File Storage"]
        PG[("PostgreSQL 16 (Flyway V1–V31)")]
        Files[("Uploaded Media (Property Images & Maps)")]
    end

    ApiClient -->|"HTTPS / JSON + Bearer JWT"| CORS --> RateLimit --> JWT --> Backend
    Backend --> ErrHandler
    AuthMod --> Google
    AuthMod --> SMTP
    FinMod --> Razorpay
    PropMod --> Geo
    Backend --> PG
    PropMod --> Files
```

### Architectural Highlights

- **Stateless JWT + Live DB Role Validation:** Every authenticated request validates both the HMAC-SHA-256 JWT signature and the user's current `ACTIVE` status and assigned role in PostgreSQL (`JwtAuthenticationFilter`), preventing stale-token privilege escalation.
- **Multi-Owner Portfolio Isolation:** Owners only access properties, units, leases, billing records, and reports belonging to their own portfolio; managers and maintenance staff only access properties explicitly assigned to them.
- **Schema-First Migrations:** Flyway manages all **31** SQL migrations (`V1`–`V31`) with Hibernate configured to `ddl-auto=validate`.
- **Idempotent Billing & Webhooks:** Rent charges enforce unique `(lease_id, billing_period)` constraints, and Razorpay webhooks deduplicate events via `razorpay_webhook_events`.

---

## Role-Based Access Control & Onboarding

Nivara supports five distinct roles with multi-role assignment and workspace switching (`/auth/switch-role`):

| Role | Scope & Responsibilities |
| :--- | :--- |
| **`ADMIN`** | Platform governance: reviews, approves, or rejects Property Owner onboarding applications. Isolated from tenant/owner business data. |
| **`OWNER`** | Portfolio owner: creates/manages properties and units, assigns managers, invites staff, reviews rental applications, manages leases, billing, reminders, and reports. |
| **`MANAGER`** | Delegated property manager: manages assigned properties, applications, leases, billing, and maintenance workflows. |
| **`MAINTENANCE_STAFF`** | Property maintenance personnel: views and updates assigned maintenance requests. |
| **`TENANT`** | Default registration role: browses available units, submits rental applications, views leases/PDFs, pays rent, and submits maintenance requests. |

### Owner & Staff Onboarding Flow

Public registration (`POST /auth/register` and `POST /auth/google`) always provisions new users as `TENANT`. Privileged roles are granted only through controlled workflows:

```mermaid
sequenceDiagram
    actor User
    participant FE as Frontend (/register)
    participant Auth as AuthController / AuthService
    participant Onb as OwnerOnboardingController
    actor Admin as Platform ADMIN

    User->>FE: Selects "Owner" tab (Email or Google Sign-In)
    FE->>Auth: POST /auth/register or POST /auth/google (role: TENANT)
    Auth-->>FE: JWT (active role: TENANT)
    FE->>Onb: GET /owner-onboarding/my
    Onb-->>FE: [] (no pending application)
    FE->>Onb: POST /owner-onboarding/apply
    Onb-->>FE: 201 Created (status: PENDING, role remains TENANT)

    Admin->>Onb: GET /owner-onboarding (ADMIN only)
    Admin->>Onb: POST /owner-onboarding/{id}/approve
    Onb-->>User: Grants OWNER role in users & user_roles
    User->>Auth: Re-authenticates -> receives OWNER JWT & OwnerDashboard
```

- **Staff Onboarding:** Owners issue time-bound invitations (`POST /invitations`) with a unique invite code, passcode, and email link. Staff accept via `POST /invitations/accept-by-code` or `POST /invitations/accept`.

---

## Core Modules

| Module | Package | Capabilities |
| :--- | :--- | :--- |
| **Auth & Security** | `auth` | Local registration/login, Google OAuth 2.0, email verification, password reset, rate limiting, role switching |
| **Owner Onboarding** | `onboarding` | Controlled admin bootstrap, authenticated owner applications, admin approval/rejection audit trail |
| **Staff Invitations** | `invitation` | Invite creation, revocation, lookup, and atomic code/token acceptance for Managers & Maintenance Staff |
| **Properties & Marketplace** | `property` | Property/unit CRUD, image & map uploads, manager assignment, geocoding, public available-unit listing |
| **Rental Applications** | `application` | Tenant unit applications and Owner/Manager approval or rejection workflow |
| **Leases & Documents** | `lease`, `document` | Lease creation from approved applications, status lifecycle, and PDF lease generation via Apache PDFBox |
| **Billing & Ledger** | `billing` | Rent charges, manual payments, Razorpay order/verification/webhooks, late fees, and ledger entries |
| **Maintenance** | `maintenance` | Tenant maintenance requests, staff assignment, status progression, and SLA escalation |
| **Reminders & Notifications** | `reminder`, `notification` | Configurable rent reminders and persistent in-app notifications |
| **Reports & Scheduler** | `report`, `scheduler` | Income/expense reporting and scheduled daily jobs (late fees, lease expiry notices, SLA checks) |

---

## Project Structure

```text
rental-management/
├── rental-management/                     # Backend Maven root & monorepo container
│   ├── Dockerfile                         # Multi-stage JDK 21 build + non-root JRE 21 runtime
│   ├── docker-compose.yml                 # Local PostgreSQL 16 + Spring Boot stack
│   ├── pom.xml                            # Spring Boot 4.1.1, Java 21, Flyway, JJWT, PDFBox
│   ├── src/
│   │   ├── main/java/com/example/rental_management/
│   │   │   ├── application/               # Rental application workflow
│   │   │   ├── auth/                      # JWT, Google OAuth, SecurityConfig, rate limiting
│   │   │   ├── billing/                   # Rent charges, payments, Razorpay, ledger
│   │   │   ├── common/                    # GlobalExceptionHandler & shared utilities
│   │   │   ├── config/                    # Dotenv & application configuration
│   │   │   ├── document/                  # PDF lease document generation
│   │   │   ├── invitation/                # Manager & maintenance staff invitations
│   │   │   ├── lease/                     # Lease lifecycle management
│   │   │   ├── maintenance/               # Maintenance requests & SLA tracking
│   │   │   ├── notification/              # In-app notification service
│   │   │   ├── onboarding/                # Owner onboarding & admin review workflow
│   │   │   ├── property/                  # Properties, units, images, maps, marketplace
│   │   │   ├── reminder/                  # Rent reminder configuration
│   │   │   ├── report/                    # Financial & operational reports
│   │   │   ├── scheduler/                 # Scheduled billing & SLA background jobs
│   │   │   └── user/                      # User entities, roles, and profile management
│   │   ├── main/resources/
│   │   │   ├── application.properties     # Runtime configuration (env-var driven)
│   │   │   └── db/migration/              # Flyway SQL migrations (V1–V31)
│   │   └── test/                          # Unit & integration test suites
│   └── nivara-frontend/                   # React 19 + TypeScript + Vite 8 + Tailwind CSS
│       ├── vercel.json                    # SPA fallback rewrite configuration
│       ├── package.json
│       ├── .env.example
│       └── src/
│           ├── components/                # Layout, auth, and reusable UI components
│           ├── context/                   # AuthContext & LenisContext
│           ├── lib/                       # Axios API client & interceptors
│           ├── pages/                     # Role-based dashboards & feature pages
│           ├── services/                  # Typed REST API service modules
│           └── types/                     # TypeScript request/response interfaces
└── README.md                              # Project documentation
```

---

## Local Development Setup

### Prerequisites

| Tool | Minimum Version |
| :--- | :--- |
| **Java JDK** | 21+ |
| **Maven** | Included via `./mvnw` / `.\mvnw.cmd` |
| **PostgreSQL** | 14+ (16 recommended) |
| **Node.js** | 18+ (with `npm`) |
| **Docker** *(optional)* | Docker Desktop / Compose v2 |

### Option A: Docker Compose (Backend + PostgreSQL)

```bash
cd rental-management
# Create a .env file with DB_USERNAME, DB_PASSWORD, and JWT_SECRET (never commit .env)
docker compose up --build
```

### Option B: Manual Local Setup

#### 1. Create the PostgreSQL Database

```sql
CREATE DATABASE rental_management;
```

Flyway applies all `V1`–`V31` migrations automatically on backend startup.

#### 2. Start the Backend (`http://localhost:8080`)

**macOS / Linux:**
```bash
cd rental-management
export DB_PASSWORD="<your-db-password>"
export JWT_SECRET="<your-random-secret-at-least-32-chars>"
./mvnw spring-boot:run
```

**Windows PowerShell:**
```powershell
cd rental-management
$env:DB_PASSWORD = "<your-db-password>"
$env:JWT_SECRET  = "<your-random-secret-at-least-32-chars>"
.\mvnw.cmd spring-boot:run
```

Verify health: `GET http://localhost:8080/actuator/health`

#### 3. Start the Frontend (`http://localhost:5173`)

```bash
cd rental-management/nivara-frontend
npm install
cp .env.example .env.local
npm run dev
```

---

## Environment Variables

> **Security Rule:** Never commit `.env`, `.env.local`, credentials, or API secrets to source control.

### Backend (`application.properties`)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `DB_PASSWORD` | **Yes** | *(none)* | PostgreSQL password |
| `JWT_SECRET` | **Yes** | *(none)* | HMAC-SHA-256 signing key (minimum 32 characters) |
| `DB_URL` | No | `jdbc:postgresql://localhost:5432/rental_management` | JDBC connection string |
| `DB_USERNAME` | No | `postgres` | PostgreSQL username |
| `JWT_EXPIRATION` | No | `3600000` | JWT expiration time in milliseconds (1 hour) |
| `CORS_ALLOWED_ORIGIN` | No | `http://localhost:5173` | Allowed frontend origin for CORS |
| `FRONTEND_URL` | No | `http://localhost:5173` | Base frontend URL for email links |
| `GOOGLE_CLIENT_ID` | No | *(empty)* | Google OAuth 2.0 Web Client ID |
| `EMAIL_DELIVERY_ENABLED` | No | `false` | Enables outbound SMTP email delivery |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USERNAME` / `SMTP_PASSWORD` / `SMTP_FROM` | No | `localhost` / `587` | SMTP configuration when mail delivery is enabled |
| `RAZORPAY_DEMO_MODE` | No | `true` | Runs billing gateway in local demo mode when `true` |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | No | *(empty)* | Razorpay credentials when live/test gateway mode is enabled |
| `UPLOAD_DIR` / `PROPERTY_MAPS_UPLOAD_DIR` | No | `./uploads/properties`, `./uploads/property-maps` | Local or mounted disk directories for uploaded media |

### Frontend (`nivara-frontend`)

| Variable | Required | Default / Format | Description |
| :--- | :---: | :--- | :--- |
| `VITE_API_URL` | **Yes** *(prod)* | `http://localhost:8080` | Backend API base URL (no trailing `/api` suffix) |
| `VITE_GOOGLE_CLIENT_ID` | No | *(empty)* | Google OAuth 2.0 Web Client ID for Google Sign-In button |

---

## Key API Endpoints

| Domain | Method & Path | Access | Summary |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/google` | Public | Tenant registration, login, Google OAuth |
| **Auth** | `POST /auth/switch-role`, `POST /auth/change-password` | Authenticated | Workspace role switching & password update |
| **Onboarding** | `POST /owner-onboarding/apply`, `GET /owner-onboarding/my` | Authenticated | Submit & track Property Owner applications |
| **Onboarding** | `GET /owner-onboarding`, `POST /owner-onboarding/{id}/approve\|reject` | `ADMIN` | Review and approve/reject Owner applications |
| **Invitations** | `POST /invitations`, `GET /invitations`, `DELETE /invitations/{id}` | `OWNER` | Manage Manager & Maintenance Staff invites |
| **Invitations** | `POST /invitations/accept-by-code`, `POST /invitations/accept` | Public | Activate staff invitation |
| **Properties** | `GET /properties`, `POST /properties`, `GET /properties/{id}` | `OWNER`, `MANAGER` | Manage properties, units, images, and managers |
| **Marketplace** | `GET /units/available` | Public | Browse available rental units |
| **Applications** | `POST /applications/units/{unitId}`, `GET /applications/my` | `TENANT` | Submit and track unit rental applications |
| **Applications** | `GET /applications/property`, `PUT /applications/{id}/review` | `OWNER`, `MANAGER` | Review tenant applications |
| **Leases** | `POST /leases/applications/{id}`, `GET /leases`, `GET /leases/{id}/document` | Role-scoped | Lease creation, listing, and PDF download |
| **Billing** | `GET /leases/{id}/charges`, `POST /leases/{id}/charges`, `POST /payments` | Role-scoped | Charges, payments, and ledger |
| **Webhooks** | `POST /webhooks/razorpay` | Signed Webhook | Idempotent payment gateway webhook handler |
| **Maintenance** | `POST /maintenance-requests/units/{id}`, `GET /maintenance-requests` | Role-scoped | Submit, assign, and resolve maintenance tickets |
| **Reports** | `GET /reports/income`, `GET /reports/expenses` | `OWNER`, `MANAGER` | Property income and expense summaries |
| **Health** | `GET /actuator/health` | Public | Container & platform health check |

---

## Testing & Build

### Backend Tests

Integration tests validate against PostgreSQL via Flyway. Supply `DB_PASSWORD` and `JWT_SECRET` before running:

```powershell
cd rental-management
$env:DB_PASSWORD = "<your-db-password>"
$env:JWT_SECRET  = "<your-random-secret-at-least-32-chars>"
.\mvnw.cmd test
```

Run fast unit tests without a database connection:

```powershell
.\mvnw.cmd test "-Dtest=FirstOwnerBootstrapAndOnboardingTest,OwnerOnboardingControllerTest,GoogleAccountLinkingTest,AuthServiceEmailAndResetTest,AuthServiceRoleSwitchTest"
```

### Frontend Build & Lint

```bash
cd rental-management/nivara-frontend
npm run lint
npm run build   # Outputs production bundle to dist/
```

---

## Deployment & Security Architecture

- **Frontend (SPA):** Built with `npm run build` (`dist/`), configured with `vercel.json` SPA rewrites so client-side routes (`/login`, `/register`, `/dashboard`, `/profile`) resolve to `index.html`.
- **Backend (Container):** Built with the multi-stage `Dockerfile` (`eclipse-temurin:21-jdk-alpine` build -> non-root `eclipse-temurin:21-jre-alpine` runtime). Requires persistent disk storage if storing uploaded property media locally.
- **Security Controls:**
  - `DB_PASSWORD` and `JWT_SECRET` have no in-file defaults; startup fails fast if omitted.
  - `server.error.include-stacktrace=never` and `GlobalExceptionHandler` ensure internal stack traces and SQL errors are never exposed to clients.
  - Only `/actuator/health` is exposed; all other Actuator management endpoints are disabled.
  - Auth endpoints are protected by `AuthRateLimitFilter`.
  - Administrative bootstrap and legacy first-owner setup endpoints are disabled by default and require explicit server-side configuration.
