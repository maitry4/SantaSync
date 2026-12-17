from datetime import datetime, timezone
import uuid

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import Settings
from app.models.secret_santa import (
    EventParticipant,
    EventStatus,
    ParticipantStatus,
    SecretSantaAssignment,
    SecretSantaEvent,
)
from app.models.user import User
from app.schemas.memory import (
    EventMemoryOut,
    MemoryCardOut,
    MemoryPhotoType,
    MyMemoryUploadStatusOut,
    OrganizerMemoryReadinessOut,
    ParticipantMemoryProgressOut,
)
from app.services.event_service import _get_event_or_404, _get_participant_or_403
from app.services.storage_service import get_storage_backend


def _photo_api_url(event_id: uuid.UUID, participant_id: uuid.UUID, photo_type: MemoryPhotoType) -> str:
    return f"/api/events/{event_id}/memories/photos/{participant_id}/{photo_type}"


def _require_completed_event(event: SecretSantaEvent) -> None:
    if event.status != EventStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="SantaSync Memories is only available after the gift exchange is marked as completed.",
        )


def _get_active_participants(db: Session, event_id: uuid.UUID) -> list[EventParticipant]:
    return list(
        db.scalars(
            select(EventParticipant)
            .options(joinedload(EventParticipant.user))
            .where(
                EventParticipant.event_id == event_id,
                EventParticipant.status == ParticipantStatus.ACTIVE.value,
            )
            .order_by(EventParticipant.joined_at.asc())
        ).all()
    )


def _to_my_upload_status(event: SecretSantaEvent, participant: EventParticipant) -> MyMemoryUploadStatusOut:
    has_self = bool(participant.self_photo_key)
    has_gift = bool(participant.gift_photo_key)
    return MyMemoryUploadStatusOut(
        event_id=event.id,
        event_status=event.status,
        memory_generated=event.memory_generated,
        memory_generated_at=event.memory_generated_at,
        has_self_photo=has_self,
        has_gift_photo=has_gift,
        self_photo_url=_photo_api_url(event.id, participant.id, "self") if has_self else None,
        gift_photo_url=_photo_api_url(event.id, participant.id, "gift") if has_gift else None,
        uploads_complete=has_self and has_gift,
    )


def get_my_memory_status(
    db: Session,
    event_id: uuid.UUID,
    user_id: uuid.UUID,
) -> MyMemoryUploadStatusOut:
    event = _get_event_or_404(db, event_id)
    participant = _get_participant_or_403(db, event.id, user_id)
    return _to_my_upload_status(event, participant)


async def upload_participant_photo(
    db: Session,
    event_id: uuid.UUID,
    user_id: uuid.UUID,
    photo_type: MemoryPhotoType,
    file: UploadFile,
    settings: Settings,
) -> MyMemoryUploadStatusOut:
    event = _get_event_or_404(db, event_id)
    _require_completed_event(event)
    participant = _get_participant_or_403(db, event.id, user_id)

    if event.memory_generated:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The event memory has already been generated and photos can no longer be changed.",
        )

    storage = get_storage_backend(settings)
    new_key = await storage.save_memory_image(event.id, file)
    old_key = participant.self_photo_key if photo_type == "self" else participant.gift_photo_key

    now = datetime.now(timezone.utc)
    if photo_type == "self":
        participant.self_photo_key = new_key
        participant.self_photo_uploaded_at = now
    else:
        participant.gift_photo_key = new_key
        participant.gift_photo_uploaded_at = now

    db.commit()
    db.refresh(participant)

    if old_key and old_key != new_key:
        storage.delete_memory_image(old_key)

    return _to_my_upload_status(event, participant)


def get_organizer_memory_readiness(
    db: Session,
    event_id: uuid.UUID,
    host_user: User,
) -> OrganizerMemoryReadinessOut:
    event = _get_event_or_404(db, event_id)
    if event.host_user_id != host_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the event organizer can view memory generation readiness.",
        )

    participants = _get_active_participants(db, event.id)
    progress_list: list[ParticipantMemoryProgressOut] = []
    completed_count = 0

    for p in participants:
        has_self = bool(p.self_photo_key)
        has_gift = bool(p.gift_photo_key)
        complete = has_self and has_gift
        if complete:
            completed_count += 1
        progress_list.append(
            ParticipantMemoryProgressOut(
                participant_id=p.id,
                name=p.user.name,
                has_self_photo=has_self,
                has_gift_photo=has_gift,
                uploads_complete=complete,
            )
        )

    total = len(participants)
    pending = total - completed_count
    ready = (
        event.status == EventStatus.COMPLETED.value
        and total > 0
        and pending == 0
        and not event.memory_generated
    )

    return OrganizerMemoryReadinessOut(
        event_id=event.id,
        event_status=event.status,
        total_active_participants=total,
        completed_uploads_count=completed_count,
        pending_uploads_count=pending,
        ready_to_generate=ready,
        memory_generated=event.memory_generated,
        memory_generated_at=event.memory_generated_at,
        participants=progress_list,
    )


def _assemble_memory_cards(db: Session, event: SecretSantaEvent) -> list[MemoryCardOut]:
    active_participants = _get_active_participants(db, event.id)
    active_by_id = {p.id: p for p in active_participants}

    for p in active_participants:
        if not p.self_photo_key or not p.gift_photo_key:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="All active participants must upload both photos before generating the event memory.",
            )

    assignments = list(
        db.scalars(
            select(SecretSantaAssignment)
            .where(SecretSantaAssignment.event_id == event.id)
            .order_by(SecretSantaAssignment.created_at.asc())
        ).all()
    )
    if not assignments:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No Secret Santa assignments found for this event.",
        )

    cards: list[MemoryCardOut] = []
    for assignment in assignments:
        santa = active_by_id.get(assignment.giver_participant_id)
        recipient = active_by_id.get(assignment.recipient_participant_id)
        if santa is None or recipient is None:
            continue

        cards.append(
            MemoryCardOut(
                assignment_id=assignment.id,
                recipient_participant_id=recipient.id,
                recipient_name=recipient.user.name,
                santa_participant_id=santa.id,
                santa_name=santa.user.name,
                recipient_photo_url=_photo_api_url(event.id, recipient.id, "self"),
                santa_photo_url=_photo_api_url(event.id, santa.id, "self"),
                gift_photo_url=_photo_api_url(event.id, recipient.id, "gift"),
            )
        )

    return cards


def preview_event_memory(
    db: Session,
    event_id: uuid.UUID,
    host_user: User,
) -> EventMemoryOut:
    event = _get_event_or_404(db, event_id)
    if event.host_user_id != host_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the event organizer can preview the event memory.",
        )
    _require_completed_event(event)
    cards = _assemble_memory_cards(db, event)
    return EventMemoryOut(
        event_id=event.id,
        event_name=event.name,
        generated_at=event.memory_generated_at,
        is_preview=True,
        cards=cards,
    )


def generate_event_memory(
    db: Session,
    event_id: uuid.UUID,
    host_user: User,
) -> EventMemoryOut:
    event = db.scalar(
        select(SecretSantaEvent)
        .where(SecretSantaEvent.id == event_id)
        .with_for_update()
    )
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Secret Santa event not found.")
    if event.host_user_id != host_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the event organizer can generate the event memory.",
        )
    _require_completed_event(event)

    if event.memory_generated:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Event memory has already been generated.",
        )

    cards = _assemble_memory_cards(db, event)
    event.memory_generated = True
    event.memory_generated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(event)

    return EventMemoryOut(
        event_id=event.id,
        event_name=event.name,
        generated_at=event.memory_generated_at,
        is_preview=False,
        cards=cards,
    )


def get_event_memory(
    db: Session,
    event_id: uuid.UUID,
    user_id: uuid.UUID,
) -> EventMemoryOut:
    event = _get_event_or_404(db, event_id)
    _get_participant_or_403(db, event.id, user_id)

    if not event.memory_generated:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The event memory has not been generated by the organizer yet.",
        )

    cards = _assemble_memory_cards(db, event)
    return EventMemoryOut(
        event_id=event.id,
        event_name=event.name,
        generated_at=event.memory_generated_at,
        is_preview=False,
        cards=cards,
    )


def get_memory_photo_bytes(
    db: Session,
    event_id: uuid.UUID,
    participant_id: uuid.UUID,
    photo_type: MemoryPhotoType,
    current_user: User,
    settings: Settings,
) -> tuple[bytes, str]:
    event = _get_event_or_404(db, event_id)
    _get_participant_or_403(db, event.id, current_user.id)

    target = db.scalar(
        select(EventParticipant).where(
            EventParticipant.id == participant_id,
            EventParticipant.event_id == event.id,
            EventParticipant.status == ParticipantStatus.ACTIVE.value,
        )
    )
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found in this event.")

    is_owner = target.user_id == current_user.id
    is_host = event.host_user_id == current_user.id

    if not event.memory_generated and not is_owner:
        if is_host:
            # Allow organizer preview only when all active participants have uploaded both photos
            active = _get_active_participants(db, event.id)
            all_ready = bool(active) and all(p.self_photo_key and p.gift_photo_key for p in active)
            if not all_ready:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Photos remain private until all uploads are complete or the memory is generated.",
                )
        else:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Other participants' photos are private until the organizer generates the event memory.",
            )

    storage_key = target.self_photo_key if photo_type == "self" else target.gift_photo_key
    if not storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not uploaded yet.")

    storage = get_storage_backend(settings)
    return storage.read_memory_image(storage_key)
