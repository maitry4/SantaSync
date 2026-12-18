import uuid

from fastapi import APIRouter, Depends, File, Response, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from app.api.deps import get_current_user
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.user import User
from app.schemas.memory import (
    EventMemoryOut,
    MemoryPhotoType,
    MyMemoryUploadStatusOut,
    OrganizerMemoryReadinessOut,
)
from app.services import memory_service

router = APIRouter(prefix="/events/{event_id}/memories", tags=["memories"])


@router.get("/my-status", response_model=MyMemoryUploadStatusOut)
def get_my_memory_upload_status(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MyMemoryUploadStatusOut:
    return memory_service.get_my_memory_status(db=db, event_id=event_id, user_id=current_user.id)


@router.post("/upload/{photo_type}", response_model=MyMemoryUploadStatusOut)
async def upload_my_memory_photo(
    event_id: uuid.UUID,
    photo_type: MemoryPhotoType,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MyMemoryUploadStatusOut:
    return await memory_service.upload_participant_photo(
        db=db,
        event_id=event_id,
        user_id=current_user.id,
        photo_type=photo_type,
        file=file,
        settings=settings,
    )


@router.get("/readiness", response_model=OrganizerMemoryReadinessOut)
def get_memory_readiness(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrganizerMemoryReadinessOut:
    return memory_service.get_organizer_memory_readiness(db=db, event_id=event_id, host_user=current_user)


@router.get("/preview", response_model=EventMemoryOut)
def preview_memory(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EventMemoryOut:
    return memory_service.preview_event_memory(db=db, event_id=event_id, host_user=current_user)


@router.post("/generate", response_model=EventMemoryOut)
def generate_memory(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EventMemoryOut:
    return memory_service.generate_event_memory(db=db, event_id=event_id, host_user=current_user)


@router.get("", response_model=EventMemoryOut)
def get_generated_memory(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EventMemoryOut:
    return memory_service.get_event_memory(db=db, event_id=event_id, user_id=current_user.id)


@router.get("/photos/{participant_id}/{photo_type}")
def get_private_memory_photo(
    event_id: uuid.UUID,
    participant_id: uuid.UUID,
    photo_type: MemoryPhotoType,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Response:
    data, media_type = memory_service.get_memory_photo_bytes(
        db=db,
        event_id=event_id,
        participant_id=participant_id,
        photo_type=photo_type,
        current_user=current_user,
        settings=settings,
    )
    return Response(
        content=data,
        media_type=media_type,
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.get("/download-zip")
def download_all_memory_cards_zip(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> StreamingResponse:
    spooled, filename = memory_service.build_memory_cards_zip(
        db=db,
        event_id=event_id,
        user_id=current_user.id,
        settings=settings,
    )

    def _iter_chunks():
        while True:
            chunk = spooled.read(65536)
            if not chunk:
                break
            yield chunk

    return StreamingResponse(
        _iter_chunks(),
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "private, no-store",
        },
        background=BackgroundTask(spooled.close),
    )
