# SantaSync

SantaSync is a Secret Santa & charitable wish-giving platform. This repository contains the existing landing page frontend, a FastAPI + PostgreSQL backend, role-based dashboards (`user`, `organization`, `admin`), an organization approval workflow, and local development abstractions for authentication and image storage.

---

## Project Architecture

```
SantaSync/
├── docker-compose.yml              # Local PostgreSQL 17 service
├── backend/
│   ├── alembic/                    # Database migrations
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py             # Auth & role-based FastAPI dependencies
│   │   │   └── routes/             # auth, organizations, admin, organization_wishlists
│   │   ├── core/config.py          # Pydantic settings from .env
│   │   ├── db/                     # SQLAlchemy base & session
│   │   ├── models/                 # User, OrganizationApplication, Wishlist
│   │   ├── schemas/                # Pydantic request/response schemas
│   │   ├── scripts/                # seed_admin.py, reset_db.py
│   │   └── services/
│   │       ├── auth_provider.py    # DevAuthProvider & CognitoAuthProvider interface
│   │       ├── storage_service.py  # LocalStorageBackend & S3StorageBackend interface
│   │       ├── user_service.py
│   │       ├── organization_service.py
│   │       └── wishlist_service.py
│   ├── .env.example
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── auth/ProtectedRoute.tsx
    │   │   └── layout/DashboardLayout.tsx
    │   ├── context/AuthContext.tsx
    │   ├── lib/api.ts
    │   └── pages/
    │       ├── LandingPage.tsx
    │       ├── LoginPage.tsx
    │       ├── UserDashboardPage.tsx
    │       ├── OrganizationDashboardPage.tsx
    │       └── AdminDashboardPage.tsx
    ├── .env.example
    └── package.json
```

---

## Local Setup

### 1. Start PostgreSQL

From the project root (`e:\SantaSync`):

```powershell
docker compose up -d
```

### 2. Configure & Start Backend

```powershell
cd backend
copy .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
python -m app.scripts.seed_admin
uvicorn app.main:app --reload --port 8000
```

The API will be available at `http://localhost:8000` (Swagger docs at `http://localhost:8000/docs` when `ENV=development`).

### 3. Configure & Start Frontend

In a second terminal:

```powershell
cd frontend
copy .env.example .env
npm install
npm run dev
```

The frontend will be available at `http://localhost:5173`.

---

## Environment Configuration

### Backend (`backend/.env`)

- `ENV`: `development` or `production`
- `DATABASE_URL`: PostgreSQL SQLAlchemy connection URL
- `CORS_ORIGINS`: Comma-separated allowed origins (e.g. `http://localhost:5173`)
- `ADMIN_EMAILS`: Comma-separated emails seeded as admin accounts (default: `admin@santasync.local`)
- `AUTH_PROVIDER`: `dev` (local mock) or `cognito` (production)
- `DEV_AUTH_SECRET`: Secret key for signing local dev JWTs
- `STORAGE_BACKEND`: `local` or `s3`
- `LOCAL_UPLOAD_DIR`: Local directory for uploaded wishlist item images (default: `uploads`)
- `MAX_UPLOAD_SIZE_BYTES`: Max image upload size in bytes (default: `5242880` / 5 MB)

### Frontend (`frontend/.env`)

- `VITE_API_BASE_URL`: Backend URL (default: `http://localhost:8000`)
- `VITE_AUTH_MODE`: `dev` or `cognito`

---

## How Local Authentication Works

- Only one sign-in button (**Continue with Google**) is shown.
- When `ENV=development` and `AUTH_PROVIDER=dev`, `POST /api/auth/dev-login` is enabled. Clicking **Continue with Google** opens a local development identity selector where you can pick a preset (Normal User or Seeded Admin) or enter any name/email.
- The backend issues a signed HS256 JWT stored in an `HttpOnly` cookie (`santasync_session`) and derives the user's identity and role exclusively from PostgreSQL on every request.
- When `ENV=production` or `AUTH_PROVIDER=cognito`, `/api/auth/dev-login` is not registered at all.

---

## Testing All Three Roles & Workflows

1. **Normal User**:
   - Click **Sign in** -> **Continue with Google** -> select **Normal User (Alice)** -> **Simulate Google Sign-In**.
   - You are redirected to `/dashboard` with the 3 placeholder cards (*Host Secret Santa*, *Join Existing*, *Fulfil a Wish*) and the **Apply as an Organization** section.
   - Submit an organization application. Confirm the status changes to `pending` and the form is locked against duplicate submissions.

2. **Admin Approval Flow**:
   - Sign out, then sign in as **Seeded Admin** (`admin@santasync.local`).
   - On first login, the backend links the authenticated subject ID (`cognito_sub`) to the seeded admin row.
   - On `/admin`, review Alice's pending application and click **Approve**.

3. **Approved Organization**:
   - Sign out and sign back in as **Normal User (Alice)**.
   - You are automatically redirected to `/organization/dashboard`.
   - Submit a wishlist with a title, description, delivery address, and optional item image (JPEG/PNG/WEBP).
   - Refresh the page or restart the servers to verify PostgreSQL & local image persistence.

4. **Rejected Application Flow**:
   - Sign in as **Second Normal User (Bob)** (`bob@example.com`), submit an organization application.
   - Sign in as **Seeded Admin**, click **Reject** on Bob's application.
   - Sign back in as Bob: `/dashboard` displays the `rejected` status, keeps Bob as a normal user, and blocks access to `/organization/dashboard`.

5. **Resetting Local Database**:
   ```powershell
   cd backend
   python -m app.scripts.reset_db
   ```
   This truncates all tables and re-seeds the configured admin account(s).

---

## Deploying to AWS (Cognito, RDS, S3)

When moving from local development to AWS production:

1. **Authentication (`backend/app/services/auth_provider.py`)**:
   - Set `ENV=production`, `AUTH_PROVIDER=cognito`, `COGNITO_REGION`, `COGNITO_USER_POOL_ID`, and `COGNITO_APP_CLIENT_ID`.
   - Implement `CognitoAuthProvider.verify_token` using Cognito's JWKS endpoint to verify RS256 JWTs and extract `sub`, `email`, `name`, and `email_verified`.
   - Set `VITE_AUTH_MODE=cognito` on the frontend and redirect **Continue with Google** to the Cognito Hosted UI using OAuth 2.0 Authorization Code Flow with PKCE.
2. **Database (Amazon RDS PostgreSQL)**:
   - Update `DATABASE_URL` to your RDS PostgreSQL endpoint and run `alembic upgrade head` followed by `python -m app.scripts.seed_admin`.
3. **Storage (`backend/app/services/storage_service.py`)**:
   - Set `STORAGE_BACKEND=s3`, `S3_BUCKET_NAME`, and `S3_REGION`, and implement `S3StorageBackend.save_wishlist_image` using `boto3` after Pillow validation.
