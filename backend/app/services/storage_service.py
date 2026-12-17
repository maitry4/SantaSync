import uuid
from io import BytesIO
from pathlib import Path
from typing import Protocol

from fastapi import HTTPException, UploadFile, status
from PIL import Image, UnidentifiedImageError

from app.core.config import Settings

ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
}

FORMAT_TO_EXTENSION = {
    "JPEG": ".jpg",
    "PNG": ".png",
    "WEBP": ".webp",
}


class StorageBackend(Protocol):
    async def save_wishlist_image(self, file: UploadFile) -> str:
        ...

    async def save_memory_image(self, event_id: uuid.UUID, file: UploadFile) -> str:
        ...

    def read_memory_image(self, storage_key: str) -> tuple[bytes, str]:
        ...

    def delete_memory_image(self, storage_key: str) -> None:
        ...


EXTENSION_TO_MEDIA_TYPE = {
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


class LocalStorageBackend:
    """Stores validated uploaded images on the local filesystem."""

    def __init__(self, upload_dir: str, max_size_bytes: int) -> None:
        self._base_dir = Path(upload_dir)
        self._wishlist_dir = self._base_dir / "wishlists"
        # Private directory outside the public /uploads static mount
        self._private_memory_dir = self._base_dir.parent / "private_uploads" / "memories"
        self._max_size_bytes = max_size_bytes

    async def _validate_and_read_image(self, file: UploadFile) -> tuple[bytes, str]:
        if file.content_type not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported image type. Allowed formats: JPEG, PNG, WEBP.",
            )

        data = await file.read()
        if not data:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded image file is empty.",
            )

        if len(data) > self._max_size_bytes:
            max_mb = self._max_size_bytes / (1024 * 1024)
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Image exceeds maximum allowed size of {max_mb:.1f} MB.",
            )

        try:
            with Image.open(BytesIO(data)) as img:
                img_format = img.format
                img.verify()
        except (UnidentifiedImageError, OSError, SyntaxError) as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is not a valid image.",
            ) from exc

        extension = FORMAT_TO_EXTENSION.get(img_format or "")
        if not extension:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported image format. Allowed formats: JPEG, PNG, WEBP.",
            )
        return data, extension

    async def save_wishlist_image(self, file: UploadFile) -> str:
        data, extension = await self._validate_and_read_image(file)
        self._wishlist_dir.mkdir(parents=True, exist_ok=True)
        safe_filename = f"{uuid.uuid4().hex}{extension}"
        destination = (self._wishlist_dir / safe_filename).resolve()

        # Guard against any path traversal even with generated filenames
        if destination.parent != self._wishlist_dir.resolve():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid upload destination.",
            )

        destination.write_bytes(data)
        return f"/uploads/wishlists/{safe_filename}"

    async def save_memory_image(self, event_id: uuid.UUID, file: UploadFile) -> str:
        data, extension = await self._validate_and_read_image(file)
        event_dir = (self._private_memory_dir / str(event_id)).resolve()
        if event_dir.parent != self._private_memory_dir.resolve():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid upload destination.",
            )
        event_dir.mkdir(parents=True, exist_ok=True)
        safe_filename = f"{uuid.uuid4().hex}{extension}"
        destination = (event_dir / safe_filename).resolve()
        if destination.parent != event_dir:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid upload destination.",
            )
        destination.write_bytes(data)
        return f"memories/{event_id}/{safe_filename}"

    def _resolve_private_memory_path(self, storage_key: str) -> Path:
        normalized = storage_key.lstrip("/")
        if not normalized.startswith("memories/"):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory photo not found.")
        relative = normalized[len("memories/"):]
        base_resolved = self._private_memory_dir.resolve()
        target = (base_resolved / relative).resolve()
        if base_resolved not in target.parents:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory photo not found.")
        return target

    def read_memory_image(self, storage_key: str) -> tuple[bytes, str]:
        target = self._resolve_private_memory_path(storage_key)
        if not target.is_file():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory photo not found.")
        media_type = EXTENSION_TO_MEDIA_TYPE.get(target.suffix.lower(), "application/octet-stream")
        return target.read_bytes(), media_type

    def delete_memory_image(self, storage_key: str) -> None:
        try:
            target = self._resolve_private_memory_path(storage_key)
            if target.is_file():
                target.unlink()
        except HTTPException:
            pass


class S3StorageBackend:
    """Placeholder for future Amazon S3 image storage integration."""

    def __init__(self, bucket_name: str, region: str) -> None:
        self._bucket_name = bucket_name
        self._region = region

    async def save_wishlist_image(self, file: UploadFile) -> str:  # noqa: ARG002
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="S3 storage backend is not configured in this local environment.",
        )

    async def save_memory_image(self, event_id: uuid.UUID, file: UploadFile) -> str:  # noqa: ARG002
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="S3 storage backend is not configured in this local environment.",
        )

    def read_memory_image(self, storage_key: str) -> tuple[bytes, str]:  # noqa: ARG002
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="S3 storage backend is not configured in this local environment.",
        )

    def delete_memory_image(self, storage_key: str) -> None:  # noqa: ARG002
        return None


def get_storage_backend(settings: Settings) -> StorageBackend:
    if settings.STORAGE_BACKEND == "local":
        return LocalStorageBackend(
            upload_dir=settings.LOCAL_UPLOAD_DIR,
            max_size_bytes=settings.MAX_UPLOAD_SIZE_BYTES,
        )
    if settings.STORAGE_BACKEND == "s3":
        return S3StorageBackend(
            bucket_name=settings.S3_BUCKET_NAME,
            region=settings.S3_REGION,
        )
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Invalid storage backend configuration.",
    )
