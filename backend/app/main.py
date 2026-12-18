import logging
from pathlib import Path

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import addresses, admin, auth, events, locations, memories, organization_wishlists, organizations, wishes
from app.core.config import Settings, get_settings
from app.services.storage_service import S3StorageBackend, get_storage_backend

settings = get_settings()

logging.basicConfig(
    level=logging.INFO if settings.ENV == "production" else logging.DEBUG,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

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
else:

    @app.get("/uploads/wishlists/{filename}")
    def redirect_s3_wishlist_image(
        filename: str,
        current_settings: Settings = Depends(get_settings),
    ) -> RedirectResponse:
        backend = get_storage_backend(current_settings)
        assert isinstance(backend, S3StorageBackend)
        url = backend.generate_wishlist_presigned_url(filename)
        return RedirectResponse(url=url, status_code=307)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
