from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.routes import addresses, admin, auth, events, locations, memories, organization_wishlists, organizations, wishes
from app.core.config import get_settings

settings = get_settings()

app = FastAPI(
    title="SantaSync API",
    version="1.0.0",
    docs_url="/docs" if settings.ENV == "development" else None,
    redoc_url="/redoc" if settings.ENV == "development" else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(addresses.router, prefix="/api")
app.include_router(locations.router, prefix="/api")
app.include_router(organizations.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(organization_wishlists.router, prefix="/api")
app.include_router(events.router, prefix="/api")
app.include_router(memories.router, prefix="/api")
app.include_router(wishes.router, prefix="/api")

if settings.STORAGE_BACKEND == "local":
    upload_path = Path(settings.LOCAL_UPLOAD_DIR)
    upload_path.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=str(upload_path)), name="uploads")


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
