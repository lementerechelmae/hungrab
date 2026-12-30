# HunGrab — Hungry Grab

**HunGrab (Hungry Grab)** is a full-stack multi-vendor food and beverage marketplace web application built with **React + Vite + TypeScript + Tailwind CSS**, interactive **Leaflet + OpenStreetMap** pinning & proximity filtering, and **Supabase (PostgreSQL, Authentication, Storage, Row Level Security, Realtime, Functions, Triggers, and Views)**.

---

## Key Features

### Customer Experience
- **Interactive Map Location & km Range Discovery:** Customers pin their delivery location on the map (or use GPS) and adjust their preferred distance range slider (`2 km`, `5 km`, `10 km`, `20 km`, or custom `1–50 km`) so only nearby approved stores and products within range are displayed.
- **Mandatory Product Pictures & Multi-Image Detail Modal:** Every menu item displays real seller-uploaded photos, pricing, stock availability (`In Stock`, `Currently Unavailable`, `Sold Out`), variations (sizes, flavors, sugar/ice levels), and optional add-ons.
- **Flexible Order Types & Scheduling:** Choose **Delivery (COD)**, **Pickup (Cash on Pickup)**, or **Dine-In Reservation (Cash at Establishment)** — either **Right Away (ASAP)** or **Scheduled** for a specific date and time.
- **Optional Customer Landmark / Reference Photo Upload:** Customers can attach a delivery drop-off landmark or reference photo during checkout visible to both customer and seller.
- **Single-Store Cart Enforcement & Tracking:** Real-time order status tracking, order chat, printable receipts, address book with map pins, favorites, and verified order reviews.

### Seller / Business Owner Portal
- **Store Application & Admin Approval Workflow:** Submit business details, multiple categories (`business_categories` M:N), operating schedule, store logo/cover, and exact shop map pin.
- **Menu & Inventory Management:** Full CRUD for products with **mandatory product image upload** (1–5 photos stored in Supabase Storage), variations/add-ons, stock tracking, low-stock alerts, and live availability statuses (`AVAILABLE`, `UNAVAILABLE`, `SOLD_OUT`, `ARCHIVED`).
- **Orders, Reservations & Cash Confirmation:** Real-time order dashboard, accept/reject with reason, status progression, cash payment confirmation, promo codes, and CSV sales report export.

### Administrator Control Panel
- **Separate Protected Admin Portal (`/admin/login`):** Public registration strictly disallows admin signup; role escalation is blocked via database triggers and RLS.
- **Marketplace Supervision:** Approve/reject/suspend seller applications, moderate products (`ADMIN_SUSPENDED`), suspend/reactivate user accounts, manage global categories & announcements, view real-time revenue charts, export CSV transaction reports, and review immutable `audit_logs`.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS v4, React Router, Lucide Icons |
| Maps & Geolocation | Leaflet + OpenStreetMap + Nominatim Geocoding + Haversine Distance |
| Backend & Database | Supabase (PostgreSQL, Auth, Storage, RLS, Realtime, RPCs, Triggers, Views) |
| Hosting & CI/CD | GitHub + Vercel (`vercel.json` SPA rewrites) |

---

## Database Highlights (3NF Normalized Schema)

The full database script lives in [`supabase/schema.sql`](./supabase/schema.sql) and includes **21 normalized tables** (3NF), including **4 M:N junction tables**:
- `business_categories` (`businesses` ↔ `categories`)
- `product_categories` (`products` ↔ `categories`)
- `order_items` (`orders` ↔ `products` with historical price/name/image snapshots)
- `favorites` (`profiles` ↔ `businesses` / `products`)

Key PostgreSQL Objects:
- **Triggers:** `on_auth_user_created` (`handle_new_user`), `trg_prevent_profile_escalation`, `trg_guard_business_admin`, `trg_enforce_product_image`, `trg_recompute_ratings`.
- **RPC Functions:** `place_order_secure`, `update_order_status_secure`, `confirm_cash_payment_secure`, `admin_review_business`, `admin_moderate_product`, `admin_set_user_status`, `calculate_distance_km`.
- **Views:** `marketplace_products_view`, `seller_dashboard_summary`, `admin_dashboard_summary`.
- **Security:** Row Level Security (`RLS`) enabled on **every application table** and all 4 Supabase Storage buckets (`product-images`, `business-images`, `customer-order-photos`, `avatars`).

---

## Local Setup & Installation

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Create `.env` from `.env.example`**
   ```bash
   cp .env.example .env
   ```
   Fill in your Supabase project credentials from **Supabase Dashboard → Project Settings → API**:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
   > **Security Notice:** Never put `SUPABASE_SERVICE_ROLE_KEY` in frontend `.env` files or commit `.env` to GitHub.

3. **Run Database Schema in Supabase**
   - Open **Supabase Dashboard → SQL Editor**.
   - Paste and execute the entire contents of `supabase/schema.sql`.

4. **Create an Administrator Account**
   - Register a user normally or create one in **Supabase Auth → Users**.
   - Run the promotion query in `supabase/seed_admin_and_demo.sql` inside the SQL Editor to set `role = 'admin'` for that email.
   - Sign in at `/admin/login`.

5. **Run Development Server**
   ```bash
   npm run dev
   ```

---

## Vercel Deployment

1. Push this repository to GitHub.
2. Import the repository in **Vercel → Add New Project**.
3. Configure Environment Variables in Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy (`vercel.json` automatically configures SPA route rewrites for React Router).
5. **In Supabase Dashboard → Authentication → URL Configuration**, set **Site URL** to your `https://<your-app>.vercel.app` domain and add `https://<your-app>.vercel.app/**` to **Redirect URLs**.

---

## API Service Endpoints

HunGrab includes a structured Node.js / Vercel Serverless API layer (`server/` + `api/`) that shares domain logic with the application:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health check returning service status, version, environment, and Supabase readiness. |
| `POST` | `/api/distance` | Computes Haversine delivery distance (`km`, label) and checks `maxRadiusKm` eligibility. |
| `POST` | `/api/stores/status` | Evaluates whether a store is currently open based on approval, overrides, and operating hours. |
| `POST` | `/api/orders/quote` | Computes order subtotal, delivery fee, capped promo discount, total, and delivery radius validation. |

### Run API & Tests Locally
```bash
# Build frontend + API server
npm run build

# Start the standalone API server on http://localhost:3001
npm run start:api

# Run all unit & integration tests
npm test

# Run individually
npm run test:unit
npm run test:integration
```

### Run via Docker
```bash
docker build -t hungrab-api .
docker run -p 3001:3001 hungrab-api
curl http://localhost:3001/api/health
```

---

## CI/CD Pipeline (GitHub Actions + Vercel + Docker)

### Chosen Tools
- **CI/CD Platform:** **GitHub Actions** ([`.github/workflows/ci-cd.yml`](./.github/workflows/ci-cd.yml)) — chosen because the repository is hosted on GitHub.
- **Deployment Target:** **Vercel** (production web app + `/api/*` serverless endpoints via [`vercel.json`](./vercel.json)), with **Docker** containerization ([`Dockerfile`](./Dockerfile)) verified during CI.
- **Test Runner:** **Vitest** (`tests/unit/*` for business logic and `tests/integration/*` for live HTTP endpoint testing).

### Required GitHub Repository Secrets (for CD)
In **GitHub → Settings → Secrets and variables → Actions**, configure either:
- **Vercel CLI Deployment (Recommended):** `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`
- **Or Vercel Deploy Hook:** `VERCEL_DEPLOY_HOOK_URL` (and optional variable `APP_BASE_URL`, defaulting to `https://hungrab.vercel.app`)
- Optional build-time variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

### Step-by-Step Pipeline Walkthrough
1. **Trigger:** Runs automatically on `push` to `main` or `feature/**`, on `pull_request` targeting `main`, or manually via `workflow_dispatch`.
2. **Continuous Integration (`ci` job):**
   - Checks out code, sets up Node.js 22, and installs dependencies with `npm ci`.
   - Runs linter (`npm run lint`) and builds both the React app and Node API (`npm run build`).
   - Runs unit tests (`npm run test:unit`) and HTTP integration tests (`npm run test:integration`) — **if any test fails, the pipeline stops immediately**.
   - Builds the Docker image (`docker build`) and verifies the container responds `200 OK` on `/api/health`.
   - Packages `dist/`, `dist-server/`, `api/`, and `vercel.json` into a zipped distribution artifact (`hungrab-dist-<sha>.zip`) via `actions/upload-artifact`.
3. **Continuous Deployment (`cd` job — `main` branch only):**
   - **Gate:** Runs only when `ci` succeeds and `github.ref == 'refs/heads/main'` (skipped on `feature/**` and pull requests).
   - **Deploy:** Downloads the verified CI artifact and deploys to Vercel production.
   - **Verification:** Polls `<deployed-url>/api/health` until it receives HTTP `200` with `"status":"ok"`.

*(Summary: `Push to main → Lint & Build (Vite + API) → Run Unit & Integration Tests → Build & Verify Docker Image → Upload Zip Artifact → Deploy to Vercel → Verify /api/health`)*

### How to Manually Trigger the Pipeline
1. Open the repository on GitHub and click the **Actions** tab.
2. Select **HunGrab API CI/CD Pipeline** from the left workflow sidebar.
3. Click **Run workflow**, choose the target branch (select `main` to run both CI and CD, or a `feature/*` branch to run CI only), pick `deploy_environment`, and click the green **Run workflow** button.
