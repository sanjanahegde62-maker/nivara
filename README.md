# Nivara — Rental Management & Lease Workflow System

A full-stack rental property management platform built with **Spring Boot 3 / Java 21** (backend) and **React + Vite + TypeScript + Tailwind CSS** (frontend).

---

## Prerequisites

| Tool | Version |
|------|---------|
| Java | 21+ |
| Maven wrapper | included (`mvnw`) |
| PostgreSQL | 14+ |
| Node.js | 18+ |

---

## 1 · Database setup

Create the database once:

```sql
CREATE DATABASE rental_management;
```

Flyway runs all migrations automatically on startup — no manual SQL execution needed.

---

## 2 · Backend environment variables

The backend requires the following environment variables at runtime.
**Never commit real values to source control.**

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `DB_PASSWORD` | **Yes** | PostgreSQL password | `secret` |
| `JWT_SECRET` | **Yes** | HMAC-SHA-256 signing key (min 32 chars) | `a-long-random-secret-key-here-32c` |
| `DB_URL` | No | JDBC connection URL | `jdbc:postgresql://localhost:5432/rental_management` |
| `DB_USERNAME` | No | PostgreSQL username | `postgres` |
| `JWT_EXPIRATION` | No | Token TTL in ms (default 3 600 000 = 1 h) | `3600000` |
| `CORS_ALLOWED_ORIGIN` | No | Frontend origin (default `http://localhost:5173`) | `https://app.example.com` |

Set them in your shell before starting:

```bash
export DB_PASSWORD=your_pg_password
export JWT_SECRET=a-long-random-secret-key-at-least-32-characters
```

---

## 3 · Start the backend

```bash
cd rental-management

# macOS / Linux
export DB_PASSWORD=your_pg_password
export JWT_SECRET=a-long-random-secret-key-at-least-32-characters
./mvnw spring-boot:run

# Windows PowerShell
$env:DB_PASSWORD='your_pg_password'
$env:JWT_SECRET='a-long-random-secret-key-at-least-32-characters'
.\mvnw.cmd spring-boot:run
```

The API is available at **http://localhost:8080**.

Health check: `GET http://localhost:8080/actuator/health`

---

## 4 · Start the frontend

```bash
cd rental-management/nivara-frontend

# Install dependencies (first time only)
npm install

# Copy the example env file and adjust if needed
cp .env.example .env.local   # default: VITE_API_URL=http://localhost:8080

# Start the dev server
npm run dev
```

The UI is available at **http://localhost:5173**.

---

## 5 · Running backend tests

Tests require the same environment variables as the server:

```bash
# macOS / Linux
export TEST_DB_PASSWORD=your_pg_password
export JWT_SECRET=a-long-random-secret-key-at-least-32-characters
./mvnw test

# Windows PowerShell
$env:TEST_DB_PASSWORD='your_pg_password'
$env:JWT_SECRET='a-long-random-secret-key-at-least-32-characters'
.\mvnw.cmd test
```

Expected result: **143 tests, 0 failures**.

---

## 6 · Building the frontend for production

```bash
cd rental-management/nivara-frontend
npm run build
# Output in dist/
```

---

## 7 · Demo accounts

Register fresh accounts via the UI at **http://localhost:5173/register** or via the API:

```http
POST /auth/register
Content-Type: application/json

{
  "name": "Alice Owner",
  "email": "alice@example.com",
  "password": "Demo1234!",
  "role": "OWNER"
}
```

Available roles: `OWNER`, `MANAGER`, `TENANT`, `MAINTENANCE_STAFF`

---

## 8 · Key API endpoints

| Method | Path | Role | Description |
|--------|------|------|-------------|
| `POST` | `/auth/register` | public | Register a new user |
| `POST` | `/auth/login` | public | Login, returns JWT |
| `POST` | `/auth/change-password` | any | Change own password |
| `GET` | `/properties` | OWNER, MANAGER | List properties |
| `POST` | `/properties` | OWNER | Create property |
| `GET` | `/properties/{id}` | OWNER, MANAGER | Property detail with units + managers |
| `GET` | `/units/available` | any | Browse available units (tenant use) |
| `POST` | `/applications/units/{unitId}` | TENANT | Apply for a unit |
| `GET` | `/applications/my` | TENANT | My applications |
| `GET` | `/applications/property` | OWNER, MANAGER | Applications for my properties |
| `PUT` | `/applications/{id}/review` | OWNER, MANAGER | Approve or reject |
| `POST` | `/leases/applications/{id}` | OWNER, MANAGER | Create lease from approved app |
| `GET` | `/leases` | any | Role-aware lease list |
| `GET` | `/leases/{id}/document` | any | Download lease PDF |
| `GET` | `/leases/{id}/charges` | any | Billing charges + balance |
| `POST` | `/leases/{id}/charges` | OWNER, MANAGER | Create rent charge |
| `POST` | `/payments` | TENANT | Record payment |
| `GET` | `/maintenance-requests` | any | Role-aware maintenance list |
| `POST` | `/maintenance-requests/units/{id}` | TENANT | Submit maintenance request |
| `GET` | `/reports/income` | OWNER, MANAGER | Income by property |
| `GET` | `/reports/expenses` | OWNER, MANAGER | Late fees by property |
| `GET` | `/actuator/health` | public | Health check |

---

## 9 · Project structure

```
rental-management/
├── rental-management/          ← Maven project root
│   ├── src/main/java/          ← Spring Boot source
│   │   └── com/example/rental_management/
│   │       ├── auth/           ← JWT auth, security config
│   │       ├── application/    ← Rental application workflow
│   │       ├── billing/        ← Rent charges, payments, ledger
│   │       ├── document/       ← PDF lease generation
│   │       ├── lease/          ← Lease lifecycle
│   │       ├── maintenance/    ← Maintenance requests + SLA
│   │       ├── property/       ← Properties, units, managers
│   │       ├── report/         ← Income & expense reports
│   │       ├── scheduler/      ← Scheduled billing / SLA jobs
│   │       └── user/           ← User directory
│   ├── src/main/resources/
│   │   ├── application.properties
│   │   └── db/migration/       ← Flyway V1–V16 migrations
│   ├── src/test/               ← 143 integration tests
│   └── nivara-frontend/        ← React + Vite + Tailwind frontend
│       ├── src/
│       │   ├── pages/          ← Page components per module
│       │   ├── services/       ← Axios API service layer
│       │   ├── components/     ← Shared UI components
│       │   ├── context/        ← Auth context + JWT storage
│       │   └── types/          ← TypeScript API types
│       └── .env.example        ← Frontend env template
└── README.md                   ← This file
```

---

## 10 · Security notes

- `DB_PASSWORD` and `JWT_SECRET` have **no in-file defaults** — the app will not start without them.
- `.env`, `.env.local`, `application-local.*`, and `*-secrets.*` are all git-ignored.
- Stack traces and internal messages are never returned in API error responses.
- Tokens are stored in `localStorage`; a 401 response automatically redirects to `/login`.
