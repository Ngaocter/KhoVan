# KhoVận — Warehouse Management System

WMS starter built with React + TypeScript, Express + TypeScript, and PostgreSQL.

> **Scope:** the application includes an authenticated React interface, PostgreSQL schema, role-based account management, catalog CRUD, warehouse document workflows, stock/report/activity views, native `.xlsx` and CSV export, password changes, and SMTP-based password recovery. Production acceptance still requires authenticated database integration/E2E tests and deployment hardening; see [the API reference](docs/API.md) and [the test report](docs/TEST-REPORT.md).

## Requirements

- Node.js 22 or later and npm
- PostgreSQL 15 or later
- A PostgreSQL connection URL with permission to create/use the application schema

## Run locally

1. Create a PostgreSQL database with your chosen provider. Run `database/schema.sql` using its SQL editor or `psql`; it creates the `dbo` schema, tables, indexes, triggers, and starter warehouses. To load the optional sample product catalog and estimated prices, run `database/seed_sample_products.sql` after the schema.
2. Copy `backend\.env.example` to `backend\.env`, then set `DATABASE_URL`, a random `JWT_SECRET` of at least 32 characters, and SMTP settings if password recovery is needed.
3. Install and build:

   ```powershell
   npm install
   npm run build
   ```

4. Create the initial administrator. Set `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (at least 14 characters), and `BOOTSTRAP_ADMIN_NAME` in the current PowerShell session, then run:

   ```powershell
   npm run seed:admin -w backend
   ```

5. Start the API and frontend:

   ```powershell
   npm run dev
   ```

6. Open `http://localhost:5173` and sign in with the administrator account created above. The API listens on `http://localhost:4000`.

The frontend proxies `/api` requests to the local API. For production, use a PostgreSQL provider with TLS, secret management, backups, and an explicit CORS origin.

Uploaded product images are stored under `backend/uploads/products/` and served as product assets. This directory is excluded from Git; persist and back it up with the application data when deploying.

## Deploy to Vercel

The Vercel configuration builds the React frontend and exposes the Express API as a Vercel Function. Import the repository with its root directory set to the repository root. Leave `VITE_API_BASE_URL` unset so the frontend calls the API on the same Vercel domain.

Create a PostgreSQL database (for example, on Neon), then configure its `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, and `APP_BASE_URL` in Vercel's environment settings. Use the provider's SSL-enabled connection string. Set `CORS_ORIGIN` and `APP_BASE_URL` to the deployed site origin. Never commit these values to the repository.

Create a **public** Vercel Blob store and add its `BLOB_READ_WRITE_TOKEN` to the Vercel project's environment variables to persist uploaded product images. Product image uploads are limited to 4 MB to fit the serverless request limit. The Vercel Function requires Blob storage to be configured; local development continues to store uploaded images under `backend/uploads/products/`.

## Project layout

- `frontend/` — responsive React dashboard, catalog, document, stock, report, activity, and employee screens
- `backend/` — Express API, JWT/RBAC middleware, PostgreSQL connection, administrator bootstrap, validation tests
- `database/schema.sql` — PostgreSQL schema, indexes, reset-token storage, and inventory-posting triggers
- `database/migrations/` — additive SQL migrations for existing installations
- `database/seed_sample_products.sql` — optional sample grocery products with estimated VND costs and local image references
- `docs/` — API reference, setup/use guide, UML, and test report

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Run API and Vite development server |
| `npm run build` | Type-check and build both workspaces |
| `npm test` | Run backend validation/auth-reset tests and frontend XLSX tests |
| `npm run seed:admin -w backend` | Create the first administrator from environment variables |
