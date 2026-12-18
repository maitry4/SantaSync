# 🎅 SantaSync

### Secret Santa, sorted. Memories made. Wishes fulfilled.

**A little Christmas magic, powered by AWS.**

SantaSync brings people together across cities through private Secret Santa exchanges and helps everyday supporters fulfil meaningful wishes from charitable organizations.

Whether you're organizing a gift exchange with friends who live miles apart or helping an organization get something it genuinely needs, SantaSync makes the process simple, private, and coordinated.

---

## 🎄 The Experience

SantaSync brings two experiences together.

### 01. Friends Secret Santa

**Distance shouldn't get in the way of Christmas.**

Organize a Secret Santa exchange with friends, family, or teammates, wherever they are.

- Create private events and invite participants through shareable links.
- Set a gift budget and let participants submit private wishlists.
- Configure pairing restrictions so certain people are never matched.
- Run a constraint-aware randomized draw.
- Handle late arrivals and dropouts before the draw without compromising assignments.
- Reveal only the authenticated participant's own match.
- Create a private SantaSync Memories experience after the exchange.

### 02. Charitable Wish Fulfilment

**Make someone's Christmas a little brighter.**

Approved orphanages, shelters, and community organizations can publish item-based wishes for supporters to fulfil.

- Organizations apply for approval before publishing wishes.
- Publish up to 100 item requests without exposing beneficiary identities.
- Supporters browse available wishes and find gifts within their budget.
- Discover suitable products through Amazon India search links.
- Claim a wish with an intended delivery window.
- Organizations confirm receipt once the item arrives.

A wish can only be claimed once, preventing multiple supporters from unknowingly committing to the same request.

### 03. SantaSync Memories

**The best part of an exchange is remembering it.**

The celebration doesn't end when gifts are exchanged.

Once an event is completed, participants can upload:
- A portrait of themselves.
- A photograph of the gift they received.

When all active participants have uploaded their photos, the organizer can generate a private memories experience.

It includes:
- A festive reveal slideshow with synthesized background music.
- Personalized vertical `1080 × 1920` reveal cards.
- Individual PNG downloads.
- A downloadable ZIP containing all generated cards.

The memories belong to the event participants. SantaSync does not publish them publicly.

---

## ✨ Why SantaSync?

Two problems inspired this project.

**The first:** Organizing Secret Santa across different cities often means spreadsheets, manually assigning people, accidentally revealing matches, and struggling when someone drops out.

**The second:** People are often willing to help charitable organizations but don't know what is actually needed, how much it costs, or how to coordinate fulfilment.

SantaSync connects these experiences through one platform.

It makes a fun seasonal tradition easier to organize while creating a straightforward way to turn goodwill into tangible gifts.

---

## ☁️ Built on AWS

SantaSync is deployed using AWS serverless infrastructure, with AWS services handling hosting, authentication, API execution, persistent storage, and private file management.

### AWS Architecture

```mermaid
flowchart TD
    U["👤 User Browser<br/>React + TypeScript + Vite"]

    subgraph AWS["☁️ AWS Cloud"]
        A["AWS Amplify<br/>Frontend Hosting"]
        C["Amazon Cognito<br/>Google OAuth 2.0 + PKCE"]
        G["Amazon API Gateway<br/>HTTP API"]
        L["AWS Lambda<br/>FastAPI + Mangum"]
        R[("Amazon RDS<br/>PostgreSQL 16")]
        S[("Amazon S3<br/>Private Object Storage")]
        W["Amazon CloudWatch<br/>Logs and Monitoring"]
    end

    U -->|"HTTPS"| A
    U <-->|"Authentication"| C
    U -->|"Authenticated API Requests"| G
    G --> L
    L <-->|"JWT / JWKS Verification"| C
    L <-->|"SQLAlchemy + SSL"| R
    L <-->|"Presigned Upload / Download URLs"| S
    L --> W
```

### AWS Services and Their Responsibilities

| AWS Service | What it does |
|---|---|
| **AWS Amplify** | Hosts the React frontend and automates builds and deployments from GitHub. |
| **Amazon Cognito** | Handles Google OAuth 2.0 authentication using Authorization Code + PKCE. |
| **Amazon API Gateway** | Provides the HTTP API entry point and routes requests to Lambda. |
| **AWS Lambda** | Runs the FastAPI backend using the Mangum ASGI adapter. |
| **Amazon RDS** | Stores relational application data in PostgreSQL 16 with SSL-enforced connections. |
| **Amazon S3** | Stores private wishlist and memories photographs with presigned URL access. |
| **Amazon CloudWatch** | Collects backend logs for debugging and operational visibility. |

The infrastructure is defined using **AWS SAM**, keeping the backend deployment reproducible and infrastructure-as-code driven.

The architecture avoids NAT Gateways and always-on application servers to keep infrastructure simple and cost-conscious.

---

## 🧠 Engineering Highlights

SantaSync isn't just a collection of CRUD operations. Several important parts of the application required careful handling of correctness, privacy, and concurrency.

### 1. Constraint-Aware Secret Santa Matching

**The challenge:** How do you generate a valid randomized draw when some participants cannot be paired with particular people?

The matching engine uses randomized backtracking with:

- Minimum Remaining Values (MRV) to prioritize participants with fewer valid choices.
- Forward checking to eliminate impossible branches early.
- Constraint validation to ensure every participant receives exactly one valid match.
- Derangement rules to prevent anyone from drawing themselves.

The solver either finds a valid assignment or reports that no valid assignment exists.

### 2. Concurrency-Safe Event Management

Late dropouts and arrivals can make a Secret Santa draw complicated.

SantaSync uses database transactions and `SELECT ... FOR UPDATE` event-row locking to coordinate event changes and draw operations.

This ensures concurrent participant changes cannot silently corrupt the assignment process.

### 3. Strict Assignment Privacy

Even the event organizer cannot retrieve everyone else's matches through the participant assignment endpoint.

The authenticated participant can retrieve only their own assignment.

This keeps the surprise intact.

### 4. Atomic Wish Claiming

What happens when two supporters try to claim the same wish simultaneously?

SantaSync uses a conditional SQL update:

`UPDATE ... WHERE status = 'available' RETURNING id`

Only one transaction can successfully claim the available wish.

This prevents duplicate claims under concurrent requests.

### 5. Privacy-First Charitable Fulfilment

Public wish listings expose item information without revealing beneficiaries' personal details.

Organization delivery addresses and phone numbers are shared only with the authenticated supporter who successfully claims a wish.

### 6. Private Memories and File Management

Memories photographs are stored in a private S3 bucket.

The backend validates uploaded images, controls access, generates personalized reveal cards, and streams ZIP archives without requiring the entire archive to be held in memory.

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite, React Router 6 |
| UI & Animation | Tailwind CSS, GSAP |
| Backend | Python, FastAPI, Pydantic v2 |
| ORM & Migrations | SQLAlchemy 2.0, Alembic |
| Authentication | Amazon Cognito, Google OAuth 2.0, PKCE, PyJWT |
| Database | PostgreSQL 16, Amazon RDS |
| Storage | Amazon S3, Boto3, Presigned URLs |
| Cloud Infrastructure | AWS SAM, AWS Amplify, API Gateway, Lambda |
| Image Processing | Pillow |
| Backend Testing | Pytest |
| Frontend Testing | Vitest, React Testing Library |

---

## 🏗️ Project Structure

```text
SantaSync/
├── amplify.yml
├── docker-compose.yml
│
├── infrastructure/
│   ├── template.yaml
│   └── samconfig.toml.example
│
├── backend/
│   ├── alembic/
│   ├── app/
│   │   ├── api/routes/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── scripts/
│   │   ├── main.py
│   │   └── lambda_handler.py
│   │
│   ├── tests/
│   ├── requirements.txt
│   └── .env.example
│
└── frontend/
    ├── public/
    ├── src/
    │   ├── components/
    │   ├── context/
    │   ├── lib/
    │   └── pages/
    ├── package.json
    └── .env.example
```

---

## 🚀 Run Locally

You can run SantaSync locally for development and testing.

### Prerequisites

- Python 3.12+
- Node.js and npm
- Docker Desktop
- Git

### 1. Start PostgreSQL

```powershell
cd e:\SantaSync
docker compose up -d
```

### 2. Set Up the Backend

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

The development reset script seeds demonstration data, including:

- One administrator.
- Seven story users.
- Three approved charitable organizations.

### 3. Set Up the Frontend

Open another terminal:

```powershell
cd e:\SantaSync\frontend

copy .env.example .env

npm install

npm run dev
```

Open:

**http://localhost:5173**

Backend API documentation:

**http://localhost:8000/docs**

---

## 🧪 Testing

SantaSync includes automated backend and frontend tests.

### Backend

```powershell
cd e:\SantaSync\backend

.\.venv\Scripts\Activate.ps1

pytest -v
```

Coverage includes matching logic, wish claiming, event lifecycle, privacy, memories, ZIP generation, S3 integration, Cognito authentication, and Lambda-related behavior.

### Frontend

```powershell
cd e:\SantaSync\frontend

npm test

npm run build
```

---

## 🎁 Made for a Little More Christmas Magic

SantaSync started with a simple thought:

**What if organizing a Secret Santa exchange was as easy as exchanging gifts? And what if the same platform could help someone receive a gift they genuinely need?**

A little coordination, a little technology, and a lot of Christmas spirit.

Built with ❤️ and AWS.

**SantaSync — Secret Santa, sorted.**