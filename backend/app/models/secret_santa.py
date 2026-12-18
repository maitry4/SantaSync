import enum
import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class EventStatus(str, enum.Enum):
    OPEN = "open"
    DRAWN = "drawn"
    COMPLETED = "completed"


class ParticipantStatus(str, enum.Enum):
    ACTIVE = "active"
    PENDING_REMATCH = "pending_rematch"
    REMOVED = "removed"
    WITHDRAWN = "withdrawn"


class SecretSantaEvent(Base):
    __tablename__ = "secret_santa_events"
    __table_args__ = (
        CheckConstraint("budget > 0", name="ck_secret_santa_events_budget_positive"),
        CheckConstraint(
            "status IN ('open', 'drawn', 'completed')",
            name="ck_secret_santa_events_status",
        ),
        CheckConstraint(
            "joining_deadline <= exchange_date",
            name="ck_secret_santa_events_deadlines",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    host_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    budget: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="INR")
    exchange_date: Mapped[date] = mapped_column(Date, nullable=False)
    joining_deadline: Mapped[date] = mapped_column(Date, nullable=False)
    location_place_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    location_formatted: Mapped[str | None] = mapped_column(String(500), nullable=True)
    location_city: Mapped[str | None] = mapped_column(String(120), nullable=True)
    location_state: Mapped[str | None] = mapped_column(String(120), nullable=True)
    location_country: Mapped[str | None] = mapped_column(String(120), nullable=True)
    location_latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    location_longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    invite_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    late_joining_enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="false",
    )
    post_draw_joining_enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="false",
    )
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default=EventStatus.OPEN.value,
        index=True,
    )
    memory_generated: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="false",
    )
    memory_generated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    host_user: Mapped["User"] = relationship("User")
    participants: Mapped[list["EventParticipant"]] = relationship(
        "EventParticipant",
        back_populates="event",
        cascade="all, delete-orphan",
    )


class EventParticipant(Base):
    __tablename__ = "event_participants"
    __table_args__ = (
        UniqueConstraint("event_id", "user_id", name="uq_event_participants_event_user"),
        CheckConstraint(
            "status IN ('active', 'pending_rematch', 'removed', 'withdrawn')",
            name="ck_event_participants_status",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("secret_santa_events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default=ParticipantStatus.ACTIVE.value,
        server_default="active",
        index=True,
    )
    joined_late: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="false",
    )
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    self_photo_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    gift_photo_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    self_photo_uploaded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    gift_photo_uploaded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    event: Mapped["SecretSantaEvent"] = relationship("SecretSantaEvent", back_populates="participants")
    user: Mapped["User"] = relationship("User")
    wishlist_items: Mapped[list["ParticipantWishlistItem"]] = relationship(
        "ParticipantWishlistItem",
        back_populates="participant",
        cascade="all, delete-orphan",
    )
    restrictions: Mapped[list["PairingRestriction"]] = relationship(
        "PairingRestriction",
        back_populates="participant",
        cascade="all, delete-orphan",
    )


class ParticipantWishlistItem(Base):
    __tablename__ = "participant_wishlist_items"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("secret_santa_events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    participant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("event_participants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    item_name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    product_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    participant: Mapped["EventParticipant"] = relationship("EventParticipant", back_populates="wishlist_items")


class PairingRestriction(Base):
    __tablename__ = "pairing_restrictions"
    __table_args__ = (
        UniqueConstraint(
            "event_id",
            "participant_id",
            "restricted_user_id",
            name="uq_pairing_restrictions_unique",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("secret_santa_events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    participant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("event_participants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    restricted_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    participant: Mapped["EventParticipant"] = relationship("EventParticipant", back_populates="restrictions")
    restricted_user: Mapped["User"] = relationship("User")


class SecretSantaAssignment(Base):
    __tablename__ = "secret_santa_assignments"
    __table_args__ = (
        UniqueConstraint("event_id", "version", "giver_participant_id", name="uq_assignments_event_ver_giver"),
        UniqueConstraint("event_id", "version", "recipient_participant_id", name="uq_assignments_event_ver_recipient"),
        CheckConstraint(
            "giver_participant_id <> recipient_participant_id",
            name="ck_assignments_no_self",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("secret_santa_events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    giver_participant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("event_participants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    recipient_participant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("event_participants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    is_current: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
