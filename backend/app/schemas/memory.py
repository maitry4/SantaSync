from datetime import datetime
from typing import Literal
import uuid

from pydantic import BaseModel

MemoryPhotoType = Literal["self", "gift"]


class MyMemoryUploadStatusOut(BaseModel):
    event_id: uuid.UUID
    event_status: str
    memory_generated: bool
    memory_generated_at: datetime | None
    has_self_photo: bool
    has_gift_photo: bool
    self_photo_url: str | None
    gift_photo_url: str | None
    uploads_complete: bool


class ParticipantMemoryProgressOut(BaseModel):
    participant_id: uuid.UUID
    name: str
    has_self_photo: bool
    has_gift_photo: bool
    uploads_complete: bool


class OrganizerMemoryReadinessOut(BaseModel):
    event_id: uuid.UUID
    event_status: str
    total_active_participants: int
    completed_uploads_count: int
    pending_uploads_count: int
    ready_to_generate: bool
    memory_generated: bool
    memory_generated_at: datetime | None
    participants: list[ParticipantMemoryProgressOut]


class MemoryCardOut(BaseModel):
    assignment_id: uuid.UUID
    recipient_participant_id: uuid.UUID
    recipient_name: str
    santa_participant_id: uuid.UUID
    santa_name: str
    recipient_photo_url: str
    santa_photo_url: str
    gift_photo_url: str


class EventMemoryOut(BaseModel):
    event_id: uuid.UUID
    event_name: str
    generated_at: datetime | None
    is_preview: bool = False
    cards: list[MemoryCardOut]
