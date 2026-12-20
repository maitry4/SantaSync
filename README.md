# 🎅 SantaSync

### Just Gifts. No Chaos.

**A little Christmas magic, powered by AWS.**

SantaSync brings people together through thoughtful gifting. It combines private Secret Santa events, charitable wish fulfilment, and shared event memories in one place.

## 🎬 Project Demo

Watch SantaSync in action:

[![SantaSync – Project Demo](https://img.youtube.com/vi/y7F2Lhaa5nI/maxresdefault.jpg)](https://www.youtube.com/watch?v=y7F2Lhaa5nI)

*Click the preview to watch the full demo.*

---

## 🎁 What is SantaSync?

SantaSync is built around three experiences:

### 1. Friends Secret Santa

Organize Secret Santa without the usual spreadsheet chaos.

- Create private Secret Santa events.
- Invite friends using an event link.
- Set budgets and manage participant wishlists.
- Add pairing restrictions.
- Generate assignments while respecting restrictions.
- Handle late arrivals and dropouts.
- Keep assignments private so participants only see their own match.

### 2. Charitable Wish Fulfilment

Make gift-giving meaningful beyond your own circle.

- Approved organizations can publish item requests.
- Supporters can browse available wishes.
- Claim a wish and provide an expected delivery window.
- Find products through Amazon search.
- Organizations can confirm receipt of fulfilled wishes.
- Beneficiary information stays private.

### 3. SantaSync Memories

Turn a Secret Santa event into something worth remembering.

- Participants upload photos and received-gift photos.
- Organizers can create event memory slideshows.
- Generate personalized reveal cards.
- Download individual cards or a ZIP containing all cards.
- Share memories outside SantaSync with participants' consent.

---

## ✨ Why SantaSync?

Gift exchanges should be about the people, not the logistics.

Traditional Secret Santa arrangements often rely on spreadsheets, manual pairing, scattered messages, and last-minute coordination. Charitable gifting can also be difficult to organize and track.

SantaSync brings these experiences together:

- **Less coordination:** Event management and assignments in one place.
- **Fairer matching:** Pairing restrictions are considered during the draw.
- **Privacy:** Personal assignments and beneficiary information are protected.
- **Meaningful giving:** Organizations can publish needs and supporters can fulfil them.
- **Lasting memories:** Turn a gift exchange into a collection of moments.

---

## 🏗️ Architecture

SantaSync uses a React frontend, a FastAPI backend, and AWS-managed services for hosting, authentication, APIs, storage, and database infrastructure.

### AWS Architecture

```mermaid
graph LR
    User["Browser<br/>React + TypeScript + Vite"]

    User -->|"HTTPS"| Amplify["AWS Amplify Hosting"]
    User -->|"Google OAuth 2.0 + PKCE"| Cognito["Amazon Cognito"]

    User -->|"HTTPS + JWT"| API["Amazon API Gateway<br/>HTTP API"]
    API --> Lambda["AWS Lambda<br/>FastAPI + Mangum"]

    Lambda -->|"JWT verification"| Cognito
    Lambda -->|"SQLAlchemy + SSL"| RDS[("Amazon RDS<br/>PostgreSQL 16")]
    Lambda -->|"Private objects<br/>Presigned URLs"| S3["Amazon S3"]
    Lambda -->|"Application logs"| CW["Amazon CloudWatch"]
```

### AWS Services

| AWS Service | Purpose |
|---|---|
| AWS Amplify Hosting | Frontend hosting |
| Amazon Cognito | User authentication and Google OAuth |
| Amazon API Gateway | Backend API entry point |
| AWS Lambda | Runs the FastAPI application |
| Amazon RDS | PostgreSQL database |
| Amazon S3 | Private image and memory storage |
| Amazon CloudWatch | Application logs and monitoring |

The application uses a serverless backend architecture. API requests are handled by API Gateway and Lambda, while PostgreSQL provides relational data storage.

---

## ⚙️ Engineering Highlights

### Constraint-Aware Secret Santa Matching & Post-Draw Rematching

The matching engine uses randomized backtracking for initial draws, incorporating Minimum Remaining Values (MRV) selection and forward checking.

For post-draw participant changes, it uses a unified **Minimum-Cost Maximum-Flow** rematching engine (`rematch_secret_santa_assignments`).

Key capabilities:

- Supports post-draw joining (organizer-enabled, with `pending_rematch` wishlist and restriction setup before finalization), post-draw withdrawal, and simultaneous joins and withdrawals.
- Preserves existing valid assignments wherever possible (cost `0` to keep vs. cost `1` to change).
- Respects all pairing restrictions and prevents self-assignment.
- Versions assignments using `version` and `is_current` for audit history.
- Rolls back atomically if no valid rematch exists.
- Never exposes other participants' matches or full assignment mappings.

### Safer Event Operations

- Database transactions protect important event operations.
- Row-level locking helps prevent conflicting event lifecycle operations.
- Assignment access is restricted to the authenticated participant.
- Wish claiming uses conditional database updates to prevent multiple users from claiming the same wish.

### Private File Storage

- Files are stored in private object storage.
- Presigned URLs provide controlled access to uploaded files.
- The backend handles file-related operations.
- Memory cards can be generated and downloaded individually or as a ZIP.

### Authentication

- Google OAuth 2.0 through Amazon Cognito.
- Authorization Code flow with PKCE.
- JWT verification using Cognito's public signing keys.
- Role-based access for different application experiences.

---

## 🛠️ Tech Stack

### Frontend

- React 18
- TypeScript
- Vite
- React Router 6
- Tailwind CSS
- GSAP
- Vitest
- React Testing Library

### Backend

- Python 3.12+
- FastAPI
- SQLAlchemy 2
- Alembic
- Pydantic v2
- PyJWT
- Pillow
- Boto3
- Mangum

### Database & Infrastructure

- PostgreSQL 16
- Docker
- AWS Amplify
- Amazon Cognito
- Amazon API Gateway
- AWS Lambda
- Amazon RDS
- Amazon S3
- Amazon CloudWatch
- AWS SAM

---

## 📁 Project Structure

```text
SantaSync/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── context/
│   │   └── ...
│   ├── package.json
│   └── vite.config.ts
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── scripts/
│   │   └── main.py
│   ├── alembic/
│   ├── tests/
│   └── requirements.txt
│
├── infrastructure/
│   └── template.yaml
│
├── amplify.yml
└── README.md
```

---

## 🚀 Run Locally

### Prerequisites

Make sure you have:

- Python 3.12+
- Node.js and npm
- Docker Desktop
- PostgreSQL tools (optional, useful for database inspection)

### 1. Clone the Repository

```bash
git clone https://github.com/maitry4/santasync.git
cd SantaSync
```

### 2. Start PostgreSQL

Start Docker Desktop, then run:

```bash
docker compose up -d
```

Make sure your PostgreSQL database is available and the database configured in your backend environment exists.

### 3. Configure the Backend

Move into the backend directory:

```bash
cd backend
```

Create a `.env` file using the environment variables required by the project.

Example configuration:

```env
DATABASE_URL=postgresql+psycopg2://<username>:<password>@localhost:5432/<database_name>

SECRET_KEY=<your-secret-key>
ALGORITHM=HS256

ENVIRONMENT=development

COGNITO_DOMAIN=
COGNITO_USER_POOL_ID=
COGNITO_CLIENT_ID=
COGNITO_REGION=
```

Use the actual environment variable names expected by the backend configuration. Never commit credentials or secrets to Git.

Install dependencies:

```bash
pip install -r requirements.txt
```

Run database migrations:

```bash
alembic upgrade head
```

Seed the development administrator account:

```bash
python -m app.scripts.seed_admin
```

Start the backend:

```bash
uvicorn app.main:app --reload --port 8000
```

The backend will be available at:

```text
http://localhost:8000
```

### 4. Start the Frontend

Open another terminal:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

The frontend will be available at:

```text
http://localhost:5173
```

---

## 🧪 Testing

### Backend Tests

From the `backend` directory:

```bash
python -m pytest -v
```

### Frontend Tests

From the `frontend` directory:

```bash
npm test
```

### Frontend Production Build

```bash
npm run build
```

Tests cover important application behavior, including authentication, Secret Santa matching, event participation, wish fulfilment, memory functionality, and frontend interactions.

---

## ☁️ Deployment

SantaSync is designed around AWS-managed services.

Infrastructure configuration:

```text
infrastructure/template.yaml
```

Frontend build and hosting configuration:

```text
amplify.yml
```

The production architecture uses:

1. **AWS Amplify Hosting** – Frontend hosting.
2. **Amazon Cognito** – Authentication.
3. **Amazon API Gateway** – Backend API endpoints.
4. **AWS Lambda + Mangum** – Runs FastAPI.
5. **Amazon RDS PostgreSQL** – Persistent relational storage.
6. **Amazon S3** – Private file storage.
7. **Amazon CloudWatch** – Application logging and monitoring.

Deployment requires configuring AWS resources, environment variables, OAuth settings, database connectivity, and storage permissions.

---

## 🔐 Security & Privacy

SantaSync handles personal event information and uploaded memories, so privacy is an important part of the design.

- Secret Santa assignments are only accessible to the assigned participant.
- Event operations are protected by authentication and authorization.
- Beneficiary information is not exposed in public wish listings.
- File storage is private.
- Presigned URLs provide controlled file access.
- Database transactions protect operations where consistency matters.
- Sensitive configuration is kept outside source control.

---

## 🎄 Built With Purpose

SantaSync is an independent project built with the goal of making gift exchanges easier, creating lasting memories, and making charitable giving more accessible.

**Just Gifts. No Chaos. A little Christmas magic, powered by AWS.** 🎅
