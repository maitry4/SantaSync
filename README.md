# SantaSync

> **Secret Santa, sorted — for friend groups across cities and charitable wishes that matter.**

SantaSync is a full-stack serverless web application built on **AWS** that brings two festive experiences together in one cohesive, privacy-first platform:

1. **Friends Secret Santa** — Host private gift exchanges across cities, share invite links, collect private wishlists, configure pairing restrictions, run a constraint-aware draw, handle late dropouts/arrivals cleanly, and generate a private **SantaSync Memories** keepsake with ZIP card downloads.
2. **Charitable Wish Fulfilment** — Approved orphanages, shelters, and community organizations publish up to 100 item wish requests (without exposing any beneficiary personal details). Everyday supporters browse wishes, discover gifts within budget on Amazon India, commit with a delivery window, and organizations confirm receipt.

---

## Why SantaSync? (Idea & Impact)

Organizing Secret Santa across cities usually collapses into messy spreadsheets, leaked matches, and awkward last-minute dropouts. Meanwhile, people who want to buy a real gift for an orphanage or shelter rarely have a simple, transparent way to see what is needed and coordinate delivery.

SantaSync solves both:
- **For friend groups & teams:** Set a budget, invite via link/code, set who cannot be paired with whom, and let the solver handle the draw—while keeping every match and wishlist strictly private.
- **For verified charities & supporters:** Organizations post concrete item requests with an approximate INR price; supporters claim a wish atomically (so two people never buy the same item) and receive the organization's delivery details only after committing.
- **For lasting memories:** Once an exchange is marked completed, participants upload a portrait and a photo of the gift they received to unlock a private **SantaSync Memories** slideshow and downloadable `1080×1920` reveal cards (individual PNGs or a backend-streamed ZIP archive).

---

## Built on AWS

SantaSync is architected for **AWS Free Tier** and low-cost serverless deployment via **AWS SAM** ([infrastructure/template.yaml](file:///e:/SantaSync/infrastructure/template.yaml)) and **AWS Amplify** ([amplify.yml](file:///e:/SantaSync/amplify.yml))—with **zero NAT Gateways** or always-on load balancers.

```mermaid
flowchart LR
  User["Browser (React + TypeScript + Vite)"] -->|"HTTPS"| Amplify["AWS Amplify Hosting"]
  User -->|"Google OAuth 2.0 + PKCE"| Cognito["Amazon Cognito Hosted UI"]
  User -->|"HTTPS + HttpOnly Cookie / Bearer JWT"| APIGW["Amazon API Gateway (HTTP API)"]
  APIGW -->|"Mangum ASGI Adapter"| Lambda["AWS Lambda (FastAPI / Python 3.12)"]
  Lambda -->|"JWKS RS256 Verification"| Cognito
  Lambda -->|"SQLAlchemy + Alembic (SSL)"| RDS[("Amazon RDS PostgreSQL 16")]
  Lambda -->|"Presigned URLs & Private Objects"| S3["Amazon S3 (Private Bucket)"]
  Lambda -->|"Structured Logs"| CW["Amazon CloudWatch Logs"]
```

| AWS Service | Role in SantaSync |
| --- | --- |
| **AWS Amplify** | Hosts the React + TypeScript + Vite SPA with automated GitHub builds and SPA rewrite rules (`_redirects`). |
| **Amazon Cognito** | Google OAuth 2.0 Authorization Code + PKCE (`S256`) login, Hosted UI, and RS256 JWKS JWT verification. |
| **Amazon API Gateway** | HTTP API routing all `/api/*` and `/uploads/wishlists/*` requests to Lambda with strict CORS and credentials support. |
| **AWS Lambda** | Serverless FastAPI execution via `Mangum` (`backend/app/lambda_handler.py`) with Lambda-tuned DB pooling. |
| **Amazon RDS (PostgreSQL 16)** | Relational source of truth (`db.t4g.micro`, SSL enforced) for users, organizations, wishes, events, restrictions, and 1-to-1 assignments. |
| **Amazon S3** | 100% private bucket (`PublicAccessBlock` + AES-256 encryption) for wishlist photos (short-lived presigned URLs) and private memory photos. |
| **Amazon CloudWatch Logs** | Centralized Lambda request and error logging (14-day retention). |

---

## Key Features & Engineering Highlights

### 1. Constraint-Aware Secret Santa Matching + Concurrency Safety
- **Backtracking Solver (`backend/app/services/matching_engine.py`)**: Uses randomized backtracking with Minimum Remaining Values (MRV) and forward checking to produce a valid derangement honoring every participant's pairing restrictions.
- **Pre-Draw Late Dropout & Late Arrival (`backend/app/services/event_service.py`)**: Organizers can soft-remove a participant (`status='removed'`) or toggle late joining before the draw without altering the original deadline. Both operations lock the event row with `SELECT ... FOR UPDATE` so a concurrent join/removal and draw can never corrupt assignments.
- **Strict Match Privacy**: `GET /api/events/{event_id}/my-assignment` queries only the authenticated giver's single assignment—nobody (not even the host) can view other participants' matches.

### 2. Charitable Wish Fulfilment
- **Atomic Claiming**: `POST /api/wishes/{wish_id}/claim` executes a conditional SQL `UPDATE ... WHERE id = :id AND status = 'available' RETURNING id` so two supporters can never claim the same wish concurrently.
- **Privacy-First Design**: Public available wish listings (`GET /api/wishes/available/paginated`) never expose street addresses or phone numbers—complete delivery details are revealed only to the supporter who claims the wish.
- **Delivery Confirmation**: Organizations confirm receipt (`fulfilled`) or mark `not-received` (incrementing `not_received_count` and returning the wish to `available`).

### 3. SantaSync Memories (Private Post-Exchange Keepsake)
- **Private Uploads & Generation**: Once an event is `completed`, active participants upload their `self` and `gift` photos (validated via Pillow, max 5 MB). When all active participants are ready, the organizer generates the memory once.
- **Slideshow, Music & ZIP Export**: Includes a festive reveal slideshow with synthesized Web Audio music, individual `1080×1920` PNG card downloads, and a **Download All Cards (ZIP)** button backed by `GET /api/events/{event_id}/memories/download-zip` (rendered server-side with Pillow and streamed via `SpooledTemporaryFile`).

### 4. Clean, Guided UX
- **Normal User Dashboard**: 3 summary cards (**Create Event**, **Join Event**, **Fulfil a Wish**) + 4 clean tabs (**Fulfil a Wish** with pagination, **All Those I Fulfilled**, **My Address**, **Apply as Organization**). Users must save their 3-field address before creating or joining an event (enforced on both frontend and backend).
- **Organization Dashboard**: 3 tabs (**Add Wish** using the saved org address automatically, **View Organization Wishes** with backend pagination and status filters, **Add / Edit Address**).
- **Events Page**: Preserved summary card + lifecycle-aware tabs (**My Assignment**, **SantaSync Memories**, **My Wishlist**, **Pairing Restrictions**, **Participants**) with disabled states for actions that no longer apply.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, React Router 6, Tailwind CSS, GSAP, Vitest + React Testing Library
- **Backend:** Python 3.12+, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, PyJWT, Pillow, Boto3, Mangum
- **Database:** PostgreSQL 16 (Docker locally, Amazon RDS in production)
- **Infrastructure:** AWS SAM (`infrastructure/template.yaml`) + AWS Amplify (`amplify.yml`)

---

## Project Structure

```text
SantaSync/
├── amplify.yml                         # AWS Amplify frontend build specification
├── docker-compose.yml                  # Local PostgreSQL 16 container
├── infrastructure/
│   ├── template.yaml                   # AWS SAM template (API GW, Lambda, RDS, S3, Cognito)
│   └── samconfig.toml.example          # Example SAM deployment parameters
├── backend/
│   ├── alembic/                        # Database migrations
│   ├── app/
│   │   ├── api/routes/                 # auth, addresses, organizations, admin, wishes, events, memories
│   │   ├── models/                     # SQLAlchemy ORM models
│   │   ├── schemas/                    # Pydantic v2 request/response contracts
│   │   ├── services/                   # Matching engine, auth providers, S3/local storage, business logic
│   │   ├── scripts/                    # reset_dev.py, reset_db.py, seed_demo.py, seed_admin.py
│   │   ├── main.py                     # FastAPI application
│   │   └── lambda_handler.py           # AWS Lambda Mangum entrypoint
│   ├── tests/                          # Pytest unit & integration suites
│   ├── .env.example
│   └── requirements.txt
└── frontend/
    ├── public/_redirects               # SPA routing fallback for AWS Amplify
    ├── src/
    │   ├── components/                 # Layout, auth guards, memories slideshow/cards, UI forms
    │   ├── context/AuthContext.tsx     # Auth state (Dev & Cognito PKCE)
    │   ├── lib/                        # API client, Cognito PKCE helper, PNG export, formatting
    │   └── pages/                      # Landing, Login, AuthCallback, Dashboards, Events
    ├── .env.example
    └── package.json
```

---

## Local Development Quickstart

### 1. Start PostgreSQL
```powershell
cd e:\SantaSync
docker compose up -d
```

### 2. Backend Setup, Reset & Demo Seed
```powershell
cd e:\SantaSync\backend
copy .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
python -m app.scripts.reset_dev
uvicorn app.main:app --reload --port 8000
```
`reset_dev` clears local uploads, resets the local database (strictly guarded against production/RDS), and seeds:
- **1 Admin** (`SantaSync Admin`)
- **7 Story Users** (`Doraemon`, `Nobita`, `Shizuka`, `Gian`, `Suneo`, `Dekisugi`, `Dorami`)
- **3 Approved Organizations** (`Palna — Delhi Council for Child Welfare`, `Shreevatsa — SOFOSH`, `Kathiawad Balashram`)

### 3. Frontend Setup
```powershell
cd e:\SantaSync\frontend
copy .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173` (Swagger UI available at `http://localhost:8000/docs` in development).

---

## Running Tests

```powershell
# Backend tests (matching engine, wish fulfilment, late dropout/arrival, privacy, memories, ZIP export, S3, Cognito, Lambda)
cd e:\SantaSync\backend
.\.venv\Scripts\Activate.ps1
pytest -v

# Frontend unit tests & production build check
cd e:\SantaSync\frontend
npm test
npm run build
```

---

<!-- ## Deploying to AWS

Follow the step-by-step [AWS Deployment Guide](file:///e:/SantaSync/docs/AWS_DEPLOYMENT_GUIDE.md) to:
1. Connect GitHub to **AWS Amplify** (`amplify.yml`).
2. Create Google OAuth 2.0 credentials.
3. Deploy the backend stack with `sam build && sam deploy` ([infrastructure/template.yaml](file:///e:/SantaSync/infrastructure/template.yaml)).
4. Run `alembic upgrade head` against Amazon RDS PostgreSQL.
5. Configure Amplify environment variables (`VITE_API_BASE_URL`, `VITE_AUTH_MODE=cognito`, `VITE_COGNITO_DOMAIN`, `VITE_COGNITO_CLIENT_ID`).

For full internal architecture details, see [DEVELOPER_GUIDE.md](file:///e:/SantaSync/docs/DEVELOPER_GUIDE.md). -->
