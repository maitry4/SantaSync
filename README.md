# SantaSync

SantaSync is a festive gift-giving and charitable wish-fulfilment platform built with **React**, **TypeScript**, **FastAPI**, and **PostgreSQL**. It brings two complementary experiences together in one cohesive application:

1. **Friends Secret Santa** — Host private gift exchanges across cities, share invite links, collect private participant wishlists, configure pairing restrictions, run a constraint-aware randomized draw, and reveal assignments privately.
2. **Charitable Wish Fulfilment** — Verified organizations (such as orphanages and community shelters) publish wish requests with approximate INR budgets and delivery addresses, and everyday users can browse, discover gifts on Amazon India, commit to fulfilling a wish with delivery details, and have receipt confirmed by the organization.

---

## Features

### Authentication & Role-Based Access
- **Three Roles**: `user` (Normal User), `organization` (Approved Organization), and `admin` (Platform Admin).
- **Session Management**: `HttpOnly` cookie-based JWT sessions (`santasync_session`) with server-side PostgreSQL user lookup and role enforcement on every request.
- **Organization Approval Workflow**: Normal users can apply as an organization; admins review pending applications and approve or reject them.

### Friends Secret Santa
- **Host Secret Santa**: Create events with name, optional description, positive gift budget, currency (default `INR`), joining deadline, and gift exchange date (`joining_deadline < exchange_date`). Automatically enrolls the host without duplication and generates a unique random invite code and shareable link (`/invite/:inviteCode`).
- **Join Existing Events**: Preview event details via an invitation link or join manually with an invite code. Enforces joining deadlines, open event status, and duplicate-participation prevention.
- **Late Participant Dropout (Pre-Draw)**: Event organizers can remove a participant before the draw starts—even after the joining deadline has passed—with a confirmation dialog. Removed participants are soft-marked (`status='removed'`), lose access to private event details, cannot rejoin, and are excluded (along with their wishlists and restrictions) from the matching engine. Organizers cannot remove themselves, and participants cannot be removed once the draw has happened or the event is completed.
- **Late Participant Arrival (Pre-Draw)**: If a friend wants to join after the original joining deadline has passed (but before the draw), the organizer can explicitly toggle **Enable Late Joining** on the event dashboard without altering the original `joining_deadline`. Eligible friends can then join via the existing invite link or code, are marked with a **Late Arrival** badge (`joined_late=True`), can submit wishlists and pairing restrictions, and are included in the draw. Late joining is automatically blocked once the draw happens or the event is completed.
- **Private Participant Wishlists**: Participants can add, edit, and delete multiple wishlist items (item name, optional description, optional product URL) while the event is `open`. Wishlists are visible only to the owner and their assigned Secret Santa giver.
- **Pairing Restrictions**: Participants can exclude specific co-participants in the same event (e.g., partners or family members). Self-restrictions and post-draw edits are blocked.
- **Constraint-Aware Matching Engine**: Uses randomized backtracking with Minimum Remaining Values (MRV) and forward checking to produce a valid derangement honoring all restrictions. Runs atomically inside a database transaction (`SELECT ... FOR UPDATE`), requires at least 3 participants, and returns a clear error without partial writes if restrictions make a draw impossible.
- **Private Assignment Reveal & Amazon Discovery**: After the draw, each participant views **Your Secret Santa Assignment** (recipient name, wishlist, budget, exchange date) and can click **Find something on Amazon** to open `https://www.amazon.in/s?k=...` with the wishlist item (or `"Gift ideas"` fallback) and event budget.

### Charitable Organization Wishlists & Wish Fulfilment
- **Organization Wish Management**: Approved organizations can publish up to **100 wish requests** with item name, optional description, approximate price in INR, delivery address, and optional product image (JPEG, PNG, WEBP up to 5 MB). Unclaimed wishes can be edited or deleted; claimed and fulfilled wishes are locked.
- **Privacy-First Design**: Beneficiary personal details, names, and photos are never collected or displayed—only item details and delivery logistics.
- **Browse & Claim Wishes**: Normal users can browse `available` wishes on their dashboard, use **Find something on Amazon** to search Amazon India within the approximate INR price, and commit to fulfilling a wish by providing an expected delivery date and time window.
- **Concurrency-Safe Claiming**: Uses an atomic conditional SQL update (`UPDATE ... WHERE id = :id AND status = 'available' RETURNING id`) so two users cannot claim the same wish simultaneously.
- **Delivery Confirmation**: Organizations view claimed wishes with the supporter's name, email, and expected delivery schedule, and can either:
  - **Confirm Received**: Marks the wish `fulfilled`, records `fulfilled_at`, and removes it from the public available list.
  - **Not Received**: Resets the wish back to `available`, clears claim/delivery fields, and increments `not_received_count` so another supporter can fulfil it.

---

## Technology Stack

### Backend
- **Python 3.11+** with **FastAPI** (`0.115.6`) & **Uvicorn** (`0.32.1`)
- **SQLAlchemy** (`2.0.36`) & **Alembic** (`1.14.0`)
- **PostgreSQL 17** (`psycopg2-binary==2.9.10`)
- **Pydantic** (`2.10.3`) & **pydantic-settings** (`2.6.1`)
- **PyJWT** (`2.10.1`), **Pillow** (`11.0.0`), **python-multipart** (`0.0.19`), **python-dotenv** (`1.0.1`)

### Frontend
- **React** (`18.3.1`) & **TypeScript** (`5.5.4`)
- **Vite** (`5.4.2`) & **React Router DOM** (`6.28.0`)
- **Tailwind CSS** (`3.4.10`) & **GSAP** (`3.12.5`)

---

## Architecture

- **Frontend (`frontend/`)**: Single-page React application styled with SantaSync's parchment/cream/Christmas-red design system. Communicates with the FastAPI backend via `fetch` with `credentials: 'include'` (`src/lib/api.ts`).
- **Backend (`backend/`)**: Modular FastAPI app organized into `api/routes` (HTTP layer), `schemas` (Pydantic validation), `services` (business logic, atomic transactions, matching engine), and `models` (SQLAlchemy ORM).
- **Authentication Abstraction (`backend/app/services/auth_provider.py`)**: Uses `DevAuthProvider` (HS256 JWTs) when `ENV=development` and `AUTH_PROVIDER=dev`, and defines `CognitoAuthProvider` for production AWS Cognito.
- **Storage Abstraction (`backend/app/services/storage_service.py`)**: Uses `LocalStorageBackend` to validate images with Pillow and store them under `uploads/wishlists/`, with `S3StorageBackend` defined for future Amazon S3 integration.

### Directory Structure

```text
SantaSync/
├── docker-compose.yml                  # Local PostgreSQL 17 service
├── README.md
├── backend/
│   ├── alembic/                        # Alembic migration scripts & env.py
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py                 # Auth & role-based FastAPI dependencies
│   │   │   └── routes/
│   │   │       ├── auth.py             # /api/auth/*
│   │   │       ├── organizations.py    # /api/organizations/*
│   │   │       ├── admin.py            # /api/admin/*
│   │   │       ├── organization_wishlists.py # /api/organization/wishlists/*
│   │   │       ├── wishes.py           # /api/wishes/*
│   │   │       └── events.py           # /api/events/* (Secret Santa)
│   │   ├── core/config.py              # Pydantic settings from .env
│   │   ├── db/                         # SQLAlchemy Base & SessionLocal
│   │   ├── models/
│   │   │   ├── user.py                 # User & UserRole
│   │   │   ├── organization_application.py
│   │   │   ├── wishlist.py             # Wishlist & WishStatus
│   │   │   └── secret_santa.py         # Events, Participants, Wishlists, Restrictions, Assignments
│   │   ├── schemas/                    # Pydantic request/response schemas
│   │   ├── scripts/
│   │   │   ├── seed_admin.py           # Seed ADMIN_EMAILS into PostgreSQL
│   │   │   └── reset_db.py             # Dev-only table truncation + re-seed
│   │   └── services/
│   │       ├── auth_provider.py
│   │       ├── storage_service.py
│   │       ├── user_service.py
│   │       ├── organization_service.py
│   │       ├── wishlist_service.py     # Wish CRUD + atomic claiming + delivery confirmation
│   │       ├── event_service.py        # Secret Santa event lifecycle & privacy enforcement
│   │       └── matching_engine.py      # Constraint-aware randomized derangement solver
│   ├── tests/
│   │   ├── test_matching_engine.py
│   │   ├── test_wish_fulfilment.py
│   │   ├── test_late_dropout.py
│   │   └── test_late_arrival.py
│   ├── .env.example
│   ├── alembic.ini
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── auth/ProtectedRoute.tsx
    │   │   ├── layout/DashboardLayout.tsx
    │   │   └── ui/
    │   ├── context/AuthContext.tsx
    │   ├── lib/
    │   │   ├── api.ts                  # Typed API client
    │   │   ├── assets.ts
    │   │   └── format.ts               # Currency, date, and Amazon India search URL helpers
    │   ├── pages/
    │   │   ├── LandingPage.tsx
    │   │   ├── LoginPage.tsx
    │   │   ├── UserDashboardPage.tsx   # Secret Santa entry + Fulfil a Wish + Org application
    │   │   ├── OrganizationDashboardPage.tsx # Wish management + delivery confirmation
    │   │   ├── AdminDashboardPage.tsx
    │   │   ├── CreateEventPage.tsx
    │   │   ├── JoinEventPage.tsx
    │   │   ├── InvitePreviewPage.tsx
    │   │   └── EventDashboardPage.tsx  # Event host/participant view + private reveal
    │   ├── App.tsx
    │   └── main.tsx
    ├── .env.example
    ├── package.json
    └── tailwind.config.js
```

---

## Database Models

| Model | Table | Purpose & Key Relationships |
| --- | --- | --- |
| `User` | `users` | Stores `cognito_sub`, `name`, `email`, `role` (`user`, `organization`, `admin`). |
| `OrganizationApplication` | `organization_applications` | One-to-one with `User` (`user_id` unique); tracks `pending`, `approved`, `rejected`. |
| `Wishlist` | `wishlists` | Organization wish items with `approximate_price`, `address`, `image_path`, `status` (`available`, `claimed`, `fulfilled`), `claimed_by_user_id`, `expected_delivery_date`, `expected_delivery_time`, `claimed_at`, `fulfilled_at`, `not_received_count`. |
| `SecretSantaEvent` | `secret_santa_events` | Hosted by `host_user_id` (`users.id`); stores `budget`, `currency`, `exchange_date`, `joining_deadline`, unique `invite_code`, `late_joining_enabled`, and `status` (`open`, `drawn`, `completed`). |
| `EventParticipant` | `event_participants` | Unique `(event_id, user_id)` linking users to Secret Santa events; tracks `status` (`active`, `removed`), `joined_late`, and `removed_at`. |
| `ParticipantWishlistItem` | `participant_wishlist_items` | Private wishlist items belonging to an `EventParticipant`. |
| `PairingRestriction` | `pairing_restrictions` | Unique `(event_id, participant_id, restricted_user_id)` exclusion rules. |
| `SecretSantaAssignment` | `secret_santa_assignments` | Private 1-to-1 giver/recipient mapping per event with unique giver, unique recipient, and no-self check constraint. |

---

## API Documentation

### Health & Auth
- `GET /api/health` — Health check (Public)
- `GET /api/auth/me` — Current user & organization application status (Authenticated)
- `PATCH /api/auth/profile` — Update optional participant city & `show_city_to_participants` privacy toggle (Authenticated)
- `GET /api/addresses/me`, `PUT /api/addresses/me`, `DELETE /api/addresses/me` — Get, save/update, or delete own complete private delivery address (Authenticated)
- `POST /api/locations/autocomplete`, `GET /api/locations/details/{place_id}` — Backend-proxied Google Places (New) search & details (Authenticated; API key stays on server)
- `POST /api/auth/logout` — Clear session cookie (Public)
- `POST /api/auth/dev-login` — Local dev sign-in (only registered when `ENV=development` and `AUTH_PROVIDER=dev`)

### Organizations & Admin
- `POST /api/organizations/apply` — Submit organization application (Authenticated)
- `GET /api/organizations/application-status` — View own application status (Authenticated)
- `GET /api/admin/applications` — List applications by status (`admin`)
- `PATCH /api/admin/applications/{application_id}/approve` — Approve organization (`admin`)
- `PATCH /api/admin/applications/{application_id}/reject` — Reject organization (`admin`)

### Organization Wishlists & Delivery Confirmation
- `POST /api/organization/wishlists` — Create wish, max 100 per org (`organization`)
- `GET /api/organization/wishlists` — List own wishes with optional `status` filter (`organization`)
- `PATCH /api/organization/wishlists/{wish_id}` — Edit unclaimed wish (`organization`)
- `DELETE /api/organization/wishlists/{wish_id}` — Delete unclaimed wish (`organization`)
- `POST /api/organization/wishlists/{wish_id}/confirm-received` — Mark claimed wish as `fulfilled` (`organization`)
- `POST /api/organization/wishlists/{wish_id}/not-received` — Reset claimed wish back to `available` (`organization`)

### Public Wish Fulfilment
- `GET /api/wishes/available` — List all `available` wishes from approved organizations (Authenticated)
- `GET /api/wishes/my-claims` — List wishes claimed by current user (Authenticated)
- `POST /api/wishes/{wish_id}/claim` — Atomically claim an available wish with delivery date/time (`user`)

### Friends Secret Santa
- `POST /api/events` — Create event and enroll host (Authenticated)
- `GET /api/events` — List events current user hosts or joined (Authenticated)
- `GET /api/events/invite/{invite_code}` — Preview event by invite code (Public / Optional auth)
- `POST /api/events/join` — Join event by invite code (Authenticated)
- `GET /api/events/{event_id}` — Event details for participants (Member)
- `PATCH /api/events/{event_id}/late-joining` — Enable or disable late joining before the draw (Host only, `open` event)
- `GET /api/events/{event_id}/participants` — Participant list (Member)
- `DELETE /api/events/{event_id}/participants/{participant_id}` — Soft-remove a participant before the draw (Host only, `open` event)
- `POST /api/events/{event_id}/leave` — Leave an `open` event if not host (Member)
- `GET /api/events/{event_id}/wishlist`, `POST`, `PATCH /{item_id}`, `DELETE /{item_id}` — Manage own private wishlist (Member)
- `GET /api/events/{event_id}/restrictions`, `POST`, `DELETE /{restriction_id}` — Manage own pairing restrictions (Member)
- `POST /api/events/{event_id}/draw` — Run atomic constraint-aware draw (Host only)
- `POST /api/events/{event_id}/complete` — Mark a `drawn` event as `completed` to unlock SantaSync Memories (Host only)
- `GET /api/events/{event_id}/my-assignment` — View only own assigned recipient and their wishlist (Member)

### SantaSync Memories (Private Event Keepsake)
- `GET /api/events/{event_id}/memories/my-status` — View own upload status (Member)
- `POST /api/events/{event_id}/memories/upload/{photo_type}` — Upload/replace own `self` or `gift` photo (Member, `completed` event before generation)
- `GET /api/events/{event_id}/memories/readiness` — View active participant upload progress & readiness (Host only)
- `GET /api/events/{event_id}/memories/preview` — Preview assembled reveal cards before generation (Host only, when ready)
- `POST /api/events/{event_id}/memories/generate` — Generate event memory once (Host only, when all active participants uploaded both photos)
- `GET /api/events/{event_id}/memories` — View generated event memory cards (Active event member, after generation)
- `GET /api/events/{event_id}/memories/photos/{participant_id}/{photo_type}` — Fetch private memory photo bytes (Authenticated active event member)

---

## Local Setup

### Prerequisites
- **Docker** (for PostgreSQL 17) or a local PostgreSQL instance
- **Python 3.11+**
- **Node.js 18+** and **npm**

### 1. Start PostgreSQL
From `e:\SantaSync`:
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
*(If you have just pulled model updates, run `alembic revision --autogenerate -m "sync schema"` before `alembic upgrade head`.)*

### 3. Configure & Start Frontend
In a second terminal:
```powershell
cd frontend
copy .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173` in your browser (API docs at `http://localhost:8000/docs` in development).

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Default / Example | Description |
| --- | --- | --- |
| `ENV` | `development` | `development` or `production` |
| `DATABASE_URL` | `postgresql+psycopg2://santasync:santasync_dev_password@localhost:5432/santasync` | PostgreSQL connection URL |
| `CORS_ORIGINS` | `["http://localhost:5173"]` or comma-separated | Allowed frontend origins |
| `ADMIN_EMAILS` | `admin@santasync.local` (`.env.example`) / `admin@gmail.com` (`config.py` default) | Seeded admin emails |
| `AUTH_PROVIDER` | `dev` | `dev` or `cognito` |
| `DEV_AUTH_SECRET` | `change-this-dev-only-secret-key-at-least-32-chars` | HS256 secret for local dev tokens |
| `AUTH_COOKIE_NAME` | `santasync_session` | Session cookie name |
| `AUTH_TOKEN_EXPIRE_MINUTES` | `1440` | Token lifetime in minutes |
| `COGNITO_REGION` | `""` | AWS Cognito region (prod) |
| `COGNITO_USER_POOL_ID` | `""` | AWS Cognito user pool ID (prod) |
| `COGNITO_APP_CLIENT_ID` | `""` | AWS Cognito app client ID (prod) |
| `STORAGE_BACKEND` | `local` | `local` or `s3` |
| `LOCAL_UPLOAD_DIR` | `uploads` | Local upload directory |
| `MAX_UPLOAD_SIZE_BYTES` | `5242880` | Max upload size (5 MB) |
| `S3_BUCKET_NAME` | `""` | AWS S3 bucket name (prod) |
| `S3_REGION` | `""` | AWS S3 region (prod) |
| `GOOGLE_MAPS_API_KEY` | `""` | Server-side Google Maps / Places API (New) key (never exposed to frontend or stored in DB) |
| `LOCATION_PROVIDER_MODE` | `mock` | `google` (live Google Places API via backend) or `mock` (built-in local dataset without an API key) |

### Frontend (`frontend/.env`)
| Variable | Default / Example | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:8000` | FastAPI backend base URL |
| `VITE_AUTH_MODE` | `dev` | `dev` or `cognito` |

---

## Location Search & Complete Delivery Addresses

SantaSync uses a **backend-proxied** location search powered by **Google Places API (New)** (`backend/app/services/location_service.py` and `backend/app/api/routes/locations.py`) together with persistent **complete delivery addresses** (`backend/app/models/delivery_address.py` and `backend/app/api/routes/addresses.py`):

- **Why the API key is backend-only**:
  - `GOOGLE_MAPS_API_KEY` lives exclusively in `backend/.env` and is **never** placed in `frontend/.env`, browser JavaScript, build artifacts, or API responses.
  - All autocomplete (`POST /api/locations/autocomplete`) and place-details (`GET /api/locations/details/{place_id}`) requests go from the frontend (`frontend/src/lib/location.ts`) to FastAPI with session cookies, and FastAPI calls Google Places API (New) server-side.
  - In Google Cloud Console, restrict `GOOGLE_MAPS_API_KEY` by **API restrictions** (`Places API (New)` only) and **Application restrictions** (your backend server IP addresses in production).
- **Complete Delivery Addresses**:
  - Every user and organization can save and update their complete delivery address (`recipient_name`, `address_line1`, `area_locality`, `city`, `state`, `postal_code`, `country`, optional `landmark`, and `phone`) via `DeliveryAddressForm` (`frontend/src/components/ui/DeliveryAddressForm.tsx`) backed by PostgreSQL table `delivery_addresses`.
  - Organizations can save a default delivery address on `OrganizationDashboardPage.tsx` (which pre-fills new wish requests) and include complete delivery addresses on each wish (`wishlists`).
- **Privacy & Access Control**:
  - Users can only view or modify their own `delivery_addresses` record (`/api/addresses/me`).
  - Secret Santa participants never see each other's home delivery addresses (only opt-in city when `show_city_to_participants` is enabled).
  - Unclaimed wishes (`GET /api/wishes/available`) expose only non-sensitive city/region (`city`, `state`, `country`, `location_display`). The organization's complete delivery address (`recipient_name`, `address_line1`, `area_locality`, `postal_code`, `landmark`, `contact_phone`, `address_details`) is revealed only to the user who claims that wish (`POST /api/wishes/{id}/claim` and `GET /api/wishes/my-claims`).
- **Running Locally Without a Google Maps API Key**: Set `LOCATION_PROVIDER_MODE=mock` in `backend/.env` (the default in `backend/.env.example`) and leave `GOOGLE_MAPS_API_KEY` blank to use the built-in backend mock dataset.

---

## Local Authentication & Test Accounts

When `ENV=development` and `AUTH_PROVIDER=dev`, `LoginPage` offers a **Local Development Mode** identity picker with quick presets:
- **Normal User (Alice)**: `alice@example.com`
- **Second Normal User (Bob)**: `bob@example.com`
- **Seeded Admin**: `admin@santasync.local` (ensure this matches `ADMIN_EMAILS` in `backend/.env` when running `python -m app.scripts.seed_admin`)

> **Security Note:** Mock/dev authentication (`POST /api/auth/dev-login`) is strictly for local development and is not registered when `ENV=production` or `AUTH_PROVIDER=cognito`.

---

## Image Storage

- **Implemented (`LocalStorageBackend`)**: Validates MIME type (`image/jpeg`, `image/png`, `image/webp`), enforces `MAX_UPLOAD_SIZE_BYTES`, verifies image integrity via Pillow, generates a UUID filename, guards against path traversal, and serves files from `/uploads/wishlists/...`.
- **Planned for Production (`S3StorageBackend`)**: The interface and configuration keys (`STORAGE_BACKEND=s3`, `S3_BUCKET_NAME`, `S3_REGION`) are in place; `S3StorageBackend.save_wishlist_image` currently raises `501 Not Implemented` until `boto3` upload logic is added for AWS deployment.

---

## Testing

Backend tests are located in `backend/tests/`:
- `backend/tests/test_matching_engine.py` — Tests 3, 4, and 10 participants, multiple restrictions, minimum participant checks, and impossible restriction combinations.
- `backend/tests/test_wish_fulfilment.py` — Tests wish lifecycle, 100-wish limit, ownership authorization, concurrent/duplicate claim prevention (`409 Conflict`), not-received reset, and receipt confirmation.
- `backend/tests/test_late_dropout.py` — Tests pre-draw participant removal, organizer/self-removal/post-draw authorization, restriction cleanup, matching exclusion, `< 3` participant draw guard, and concurrent removal vs draw locking.
- `backend/tests/test_late_arrival.py` — Tests late-joining toggle authorization, preserving original deadline, post-deadline join rules, `joined_late` tracking, post-draw blocks, matching inclusion with restrictions, and concurrent join vs draw locking.
- `backend/tests/test_location_features.py` — Tests structured location validation, optional event location, participant city privacy controls, organization registration location, charitable delivery address preservation, and private delivery address authorization.
- `backend/tests/test_memories.py` — Tests participant photo uploads, file validation, organizer readiness/generation guards, removed participant exclusion, assignment-to-card mapping, private photo authorization, and assignment preservation.

Frontend tests are located in `frontend/src/`:
- `frontend/src/lib/__tests__/location.test.ts` — Tests Google Places API (New) field extraction, session tokens, field masks, and API failure handling with mocked `fetch`.
- `frontend/src/components/ui/__tests__/LocationSelector.test.tsx` — Tests debounced search, suggestion selection, clearing, empty states, and API error states.
- `frontend/src/components/memories/__tests__/Memories.test.tsx` — Tests `RevealCard` rendering and `MemorySlideshow` navigation/music mute controls.

Run the backend test suite (with PostgreSQL running and migrations applied):
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pip install pytest
pytest -v
```

Run the frontend production type-check & build:
```powershell
cd frontend
npm run build
```

---

## Deployment & Production Readiness

SantaSync is ready for AWS deployment using the included SAM template ([infrastructure/template.yaml](infrastructure/template.yaml)) and Amplify build spec ([amplify.yml](amplify.yml)). See [docs/AWS_DEPLOYMENT_GUIDE.md](docs/AWS_DEPLOYMENT_GUIDE.md) for the complete step-by-step guide:

- **Frontend**: AWS Amplify (`VITE_AUTH_MODE=cognito`, `VITE_API_BASE_URL`, `VITE_COGNITO_DOMAIN`, `VITE_COGNITO_CLIENT_ID`).
- **Authentication**: Amazon Cognito Hosted UI (Google OAuth 2.0 PKCE on `/auth/callback`, `POST /api/auth/cognito-session`, and JWKS RS256 verification).
- **Backend**: FastAPI on AWS Lambda via Mangum (`backend/app/lambda_handler.py`) behind API Gateway HTTP API.
- **Database**: Amazon RDS PostgreSQL 16 with Alembic migrations and Lambda-safe connection pooling.
- **Image Storage**: Private Amazon S3 (`S3StorageBackend`) with presigned URLs for wishlist images and authorized streaming for private memory photos and ZIP downloads.

---

## Local Reset & Seed Scripts

To cleanly reset the local development database + local storage and seed the demo accounts (1 admin, 7 Doraemon story users, and 3 organizations):

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m app.scripts.reset_dev
```

- **AWS Production Integrations**: `CognitoAuthProvider.verify_token` and `S3StorageBackend.save_wishlist_image` are placeholders awaiting AWS Cognito and S3 deployment configuration.
- **Secret Santa Lifecycle Extras**: Post-draw rematching is not implemented in this version (pre-draw participant dropout and marking a drawn event `completed` for SantaSync Memories are supported).
- **Notifications**: Email/push notifications for event invites, draws, and wish claims are not implemented.

---

## Troubleshooting

- **Admin login returns normal user role**: Ensure the email in `backend/.env` (`ADMIN_EMAILS`) matches the email you sign in with, then run `python -m app.scripts.seed_admin`.
- **Alembic migration errors**: Make sure Docker PostgreSQL is running (`docker compose up -d`) and `DATABASE_URL` in `backend/.env` is reachable.
- **CORS / Cookie issues**: Verify `CORS_ORIGINS` in `backend/.env` includes `http://localhost:5173` and `VITE_API_BASE_URL` in `frontend/.env` matches `http://localhost:8000` (avoid mixing `127.0.0.1` and `localhost`).
- **Image upload fails**: Confirm the file is JPEG, PNG, or WEBP and under 5 MB.
