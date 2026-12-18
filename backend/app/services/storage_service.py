import uuid
from io import BytesIO
from pathlib import Path
from typing import Protocol

import boto3
from botocore.exceptions import BotoCoreError, ClientError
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

EXTENSION_TO_MEDIA_TYPE = {
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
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


async def validate_and_read_image(file: UploadFile, max_size_bytes: int) -> tuple[bytes, str, str]:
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

    if len(data) > max_size_bytes:
        max_mb = max_size_bytes / (1024 * 1024)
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
    media_type = EXTENSION_TO_MEDIA_TYPE.get(extension, "application/octet-stream")
    return data, extension, media_type


class LocalStorageBackend:
    """Stores validated uploaded images on the local filesystem."""

    def __init__(self, upload_dir: str, max_size_bytes: int) -> None:
        self._base_dir = Path(upload_dir)
        self._wishlist_dir = self._base_dir / "wishlists"
        # Private directory outside the public /uploads static mount
        self._private_memory_dir = self._base_dir.parent / "private_uploads" / "memories"
        self._max_size_bytes = max_size_bytes

    async def save_wishlist_image(self, file: UploadFile) -> str:
        data, extension, _ = await validate_and_read_image(file, self._max_size_bytes)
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
        data, extension, _ = await validate_and_read_image(file, self._max_size_bytes)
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
    """Amazon S3 storage backend for private wishlist and memory objects."""

    def __init__(
        self,
        bucket_name: str,
        region: str,
        max_size_bytes: int,
        client=None,
    ) -> None:
        self._bucket_name = bucket_name.strip()
        self._region = region.strip()
        self._max_size_bytes = max_size_bytes
        if not self._bucket_name or not self._region:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="S3 storage is not configured on the server.",
            )
        self._client = client or boto3.client("s3", region_name=self._region)

    async def save_wishlist_image(self, file: UploadFile) -> str:
        data, extension, media_type = await validate_and_read_image(file, self._max_size_bytes)
        safe_filename = f"{uuid.uuid4().hex}{extension}"
        object_key = f"wishlists/{safe_filename}"
        try:
            self._client.put_object(
                Bucket=self._bucket_name,
                Key=object_key,
                Body=data,
                ContentType=media_type,
                ServerSideEncryption="AES256",
            )
        except (BotoCoreError, ClientError) as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to store wishlist image in S3.",
            ) from exc
        return f"/uploads/wishlists/{safe_filename}"

    def generate_wishlist_presigned_url(self, filename: str, expires_in: int = 900) -> str:
        safe_name = Path(filename).name
        if not safe_name or safe_name != filename or ".." in safe_name:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Image not found.")
        object_key = f"wishlists/{safe_name}"
        try:
            return self._client.generate_presigned_url(
                "get_object",
                Params={"Bucket": self._bucket_name, "Key": object_key},
                ExpiresIn=expires_in,
            )
        except (BotoCoreError, ClientError) as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to generate image access URL.",
            ) from exc

    async def save_memory_image(self, event_id: uuid.UUID, file: UploadFile) -> str:
        data, extension, media_type = await validate_and_read_image(file, self._max_size_bytes)
        safe_filename = f"{uuid.uuid4().hex}{extension}"
        object_key = f"memories/{event_id}/{safe_filename}"
        try:
            self._client.put_object(
                Bucket=self._bucket_name,
                Key=object_key,
                Body=data,
                ContentType=media_type,
                ServerSideEncryption="AES256",
            )
        except (BotoCoreError, ClientError) as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to store memory photo in S3.",
            ) from exc
        return object_key

    def read_memory_image(self, storage_key: str) -> tuple[bytes, str]:
        normalized = storage_key.lstrip("/")
        if not normalized.startswith("memories/"):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory photo not found.")
        try:
            obj = self._client.get_object(Bucket=self._bucket_name, Key=normalized)
            data = obj["Body"].read()
            media_type = obj.get("ContentType") or EXTENSION_TO_MEDIA_TYPE.get(
                Path(normalized).suffix.lower(),
                "application/octet-stream",
            )
            return data, media_type
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "")
            if code in {"NoSuchKey", "404"}:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Memory photo not found.",
                ) from exc
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to read memory photo from S3.",
            ) from exc
        except BotoCoreError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to read memory photo from S3.",
            ) from exc

    def delete_memory_image(self, storage_key: str) -> None:
        normalized = storage_key.lstrip("/")
        if not normalized.startswith("memories/"):
            return
        try:
            self._client.delete_object(Bucket=self._bucket_name, Key=normalized)
        except (BotoCoreError, ClientError):
            pass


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
            max_size_bytes=settings.MAX_UPLOAD_SIZE_BYTES,
        )
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Invalid storage backend configuration.",
    )
