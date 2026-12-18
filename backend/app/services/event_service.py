from datetime import date, datetime, timezone
import secrets
import uuid

from fastapi import HTTPException, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models.delivery_address import DeliveryAddress
from app.models.secret_santa import (
    EventParticipant,
    EventStatus,
    PairingRestriction,
    ParticipantStatus,
    ParticipantWishlistItem,
    SecretSantaAssignment,
    SecretSantaEvent,
)
from app.models.user import User
from app.schemas.event import (
    DrawResponseOut,
    EventCreateRequest,
    EventInvitePreviewOut,
    EventParticipantOut,
    EventSummaryOut,
    MyAssignmentOut,
    RematchRequest,
    RematchResponseOut,
    RemoveParticipantOut,
    RestrictionOut,
    WishlistItemCreateRequest,
    WishlistItemOut,
    WishlistItemUpdateRequest,
)
from app.schemas.location import LocationData
from app.services.matching_engine import (
    MatchingError,
    generate_secret_santa_assignments,
    rematch_secret_santa_assignments,
)

_INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _generate_unique_invite_code(db: Session, length: int = 10) -> str:
    for _ in range(10):
        code = "".join(secrets.choice(_INVITE_ALPHABET) for _ in range(length))
        exists = db.scalar(select(SecretSantaEvent.id).where(SecretSantaEvent.invite_code == code))
        if exists is None:
            return code
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Unable to generate a unique invite code. Please try again.",
    )


def _get_event_or_404(db: Session, event_id: uuid.UUID) -> SecretSantaEvent:
    event = db.scalar(
        select(SecretSantaEvent)
        .options(joinedload(SecretSantaEvent.host_user))
        .where(SecretSantaEvent.id == event_id)
    )
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Secret Santa event not found.")
    return event


def _get_participant_or_403(
    db: Session,
    event_id: uuid.UUID,
    user_id: uuid.UUID,
    *,
    allow_pending: bool = False,
) -> EventParticipant:
    allowed_statuses = (
        (ParticipantStatus.ACTIVE.value, ParticipantStatus.PENDING_REMATCH.value)
        if allow_pending
        else (ParticipantStatus.ACTIVE.value,)
    )
    participant = db.scalar(
        select(EventParticipant).where(
            EventParticipant.event_id == event_id,
            EventParticipant.user_id == user_id,
            EventParticipant.status.in_(allowed_statuses),
        )
    )
    if participant is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not an active participant in this Secret Santa event.",
        )
    return participant


def _event_location_out(event: SecretSantaEvent, include_coords: bool = True) -> LocationData | None:
    if not any(
        [
            event.location_place_id,
            event.location_formatted,
            event.location_city,
            event.location_state,
            event.location_country,
        ]
    ):
        return None
    return LocationData(
        place_id=event.location_place_id if include_coords else None,
        formatted_address=event.location_formatted,
        city=event.location_city,
        state=event.location_state,
        country=event.location_country,
        latitude=event.location_latitude if include_coords else None,
        longitude=event.location_longitude if include_coords else None,
    )


def _to_event_summary(db: Session, event: SecretSantaEvent, current_user_id: uuid.UUID) -> EventSummaryOut:
    participant_count = (
        db.scalar(
            select(func.count(EventParticipant.id)).where(
                EventParticipant.event_id == event.id,
                EventParticipant.status == ParticipantStatus.ACTIVE.value,
            )
        )
        or 0
    )
    pending_rematch_count = (
        db.scalar(
            select(func.count(EventParticipant.id)).where(
                EventParticipant.event_id == event.id,
                EventParticipant.status == ParticipantStatus.PENDING_REMATCH.value,
            )
        )
        or 0
    )
    my_status = (
        db.scalar(
            select(EventParticipant.status).where(
                EventParticipant.event_id == event.id,
                EventParticipant.user_id == current_user_id,
            )
        )
        or ParticipantStatus.ACTIVE.value
    )
    return EventSummaryOut(
        id=event.id,
        host_user_id=event.host_user_id,
        host_name=event.host_user.name,
        name=event.name,
        description=event.description,
        budget=event.budget,
        currency=event.currency,
        exchange_date=event.exchange_date,
        joining_deadline=event.joining_deadline,
        location=_event_location_out(event, include_coords=True),
        invite_code=event.invite_code,
        late_joining_enabled=event.late_joining_enabled,
        post_draw_joining_enabled=event.post_draw_joining_enabled,
        status=event.status,
        memory_generated=event.memory_generated,
        memory_generated_at=event.memory_generated_at,
        participant_count=participant_count,
        pending_rematch_count=pending_rematch_count,
        my_participant_status=my_status,
        is_host=event.host_user_id == current_user_id,
        created_at=event.created_at,
        updated_at=event.updated_at,
    )


def _require_saved_address(db: Session, user_id: uuid.UUID) -> None:
    has_address = db.scalar(select(DeliveryAddress.id).where(DeliveryAddress.user_id == user_id))
    if has_address is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please save your address in My Address on your dashboard before creating or joining an event.",
        )


def create_event(db: Session, host_user: User, payload: EventCreateRequest) -> EventSummaryOut:
    _require_saved_address(db, host_user.id)
    invite_code = _generate_unique_invite_code(db)
    loc = payload.location
    event = SecretSantaEvent(
        host_user_id=host_user.id,
        name=payload.name,
        description=payload.description,
        budget=payload.budget,
        currency=payload.currency,
        exchange_date=payload.exchange_date,
        joining_deadline=payload.joining_deadline,
        location_place_id=loc.place_id if loc else None,
        location_formatted=loc.formatted_address if loc else None,
        location_city=loc.city if loc else None,
        location_state=loc.state if loc else None,
        location_country=loc.country if loc else None,
        location_latitude=loc.latitude if loc else None,
        location_longitude=loc.longitude if loc else None,
        invite_code=invite_code,
        status=EventStatus.OPEN.value,
    )
    db.add(event)
    db.flush()

    host_participant = EventParticipant(
        event_id=event.id,
        user_id=host_user.id,
    )
    db.add(host_participant)
    db.commit()
    db.refresh(event)
    return _to_event_summary(db, event, host_user.id)


def list_user_events(db: Session, user_id: uuid.UUID) -> list[EventSummaryOut]:
    events = db.scalars(
        select(SecretSantaEvent)
        .join(EventParticipant, EventParticipant.event_id == SecretSantaEvent.id)
        .options(joinedload(SecretSantaEvent.host_user))
        .where(
            EventParticipant.user_id == user_id,
            EventParticipant.status.in_(
                [ParticipantStatus.ACTIVE.value, ParticipantStatus.PENDING_REMATCH.value]
            ),
        )
        .order_by(SecretSantaEvent.created_at.desc())
    ).all()
    return [_to_event_summary(db, event, user_id) for event in events]


def get_event_details(db: Session, event_id: uuid.UUID, user_id: uuid.UUID) -> EventSummaryOut:
    event = _get_event_or_404(db, event_id)
    _get_participant_or_403(db, event.id, user_id, allow_pending=True)
    return _to_event_summary(db, event, user_id)


def get_invite_preview(
    db: Session,
    invite_code: str,
    current_user: User | None = None,
) -> EventInvitePreviewOut:
    normalized_code = invite_code.strip().upper()
    event = db.scalar(
        select(SecretSantaEvent)
        .options(joinedload(SecretSantaEvent.host_user))
        .where(SecretSantaEvent.invite_code == normalized_code)
    )
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation link or code is invalid.",
        )

    participant_count = (
        db.scalar(
            select(func.count(EventParticipant.id)).where(
                EventParticipant.event_id == event.id,
                EventParticipant.status == ParticipantStatus.ACTIVE.value,
            )
        )
        or 0
    )

    already_joined = False
    was_removed = False
    if current_user is not None:
        existing = db.scalar(
            select(EventParticipant).where(
                EventParticipant.event_id == event.id,
                EventParticipant.user_id == current_user.id,
            )
        )
        if existing is not None:
            if existing.status in (ParticipantStatus.ACTIVE.value, ParticipantStatus.PENDING_REMATCH.value):
                already_joined = True
            else:
                was_removed = True

    can_join = True
    blocked_reason: str | None = None
    if already_joined:
        can_join = False
        blocked_reason = "You have already joined this Secret Santa event."
    elif was_removed:
        can_join = False
        blocked_reason = "You are no longer a participant in this event."
    elif event.status == EventStatus.DRAWN.value:
        if not event.post_draw_joining_enabled:
            can_join = False
            blocked_reason = "Registration is closed because the Secret Santa draw has already happened."
    elif event.status == EventStatus.COMPLETED.value:
        can_join = False
        blocked_reason = "This Secret Santa event has already been completed."
    elif event.status != EventStatus.OPEN.value:
        can_join = False
        blocked_reason = "This Secret Santa event is closed to new participants."
    elif date.today() > event.joining_deadline and not event.late_joining_enabled:
        can_join = False
        blocked_reason = "The joining deadline for this event has passed and late joining is not enabled."

    return EventInvitePreviewOut(
        id=event.id,
        name=event.name,
        description=event.description,
        budget=event.budget,
        currency=event.currency,
        exchange_date=event.exchange_date,
        joining_deadline=event.joining_deadline,
        location=_event_location_out(event, include_coords=False),
        invite_code=event.invite_code,
        late_joining_enabled=event.late_joining_enabled,
        post_draw_joining_enabled=event.post_draw_joining_enabled,
        status=event.status,
        host_name=event.host_user.name,
        participant_count=participant_count,
        already_joined=already_joined,
        can_join=can_join,
        join_blocked_reason=blocked_reason,
    )


def join_event_by_code(db: Session, user: User, invite_code: str) -> EventSummaryOut:
    _require_saved_address(db, user.id)
    normalized_code = invite_code.strip().upper()
    # Lock the event row so concurrent joins and draw execution serialize cleanly
    event = db.scalar(
        select(SecretSantaEvent)
        .where(SecretSantaEvent.invite_code == normalized_code)
        .with_for_update()
    )
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No Secret Santa event found with that invite code.",
        )

    existing = db.scalar(
        select(EventParticipant).where(
            EventParticipant.event_id == event.id,
            EventParticipant.user_id == user.id,
        )
    )
    if existing is not None:
        if existing.status in (ParticipantStatus.REMOVED.value, ParticipantStatus.WITHDRAWN.value):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are no longer a participant in this event and cannot rejoin.",
            )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You are already a participant in this event.",
        )

    if event.status == EventStatus.DRAWN.value:
        if not event.post_draw_joining_enabled:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Registration is closed because the Secret Santa draw has already happened.",
            )
        participant = EventParticipant(
            event_id=event.id,
            user_id=user.id,
            status=ParticipantStatus.PENDING_REMATCH.value,
            joined_late=True,
        )
        db.add(participant)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You are already a participant in this event.",
            ) from exc
        return _to_event_summary(db, event, user.id)

    if event.status == EventStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This Secret Santa event has already been completed.",
        )
    if event.status != EventStatus.OPEN.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot join this event because it is no longer open.",
        )

    is_past_deadline = date.today() > event.joining_deadline
    if is_past_deadline and not event.late_joining_enabled:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot join because the joining deadline has passed and late joining is disabled.",
        )

    participant = EventParticipant(
        event_id=event.id,
        user_id=user.id,
        joined_late=is_past_deadline,
    )
    db.add(participant)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You are already a participant in this event.",
        ) from exc

    return _to_event_summary(db, event, user.id)


def update_late_joining(
    db: Session,
    event_id: uuid.UUID,
    enabled: bool,
    host_user: User,
) -> EventSummaryOut:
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
            detail="Only the event organizer can change late-joining settings.",
        )

    if event.status != EventStatus.OPEN.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Late-joining settings cannot be changed after the Secret Santa draw has started.",
        )

    event.late_joining_enabled = enabled
    db.commit()
    db.refresh(event)
    return _to_event_summary(db, event, host_user.id)


def update_post_draw_joining(
    db: Session,
    event_id: uuid.UUID,
    enabled: bool,
    host_user: User,
) -> EventSummaryOut:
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
            detail="Only the event organizer can change post-draw joining settings.",
        )

    if event.status == EventStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Post-draw joining cannot be changed after the exchange is completed.",
        )
    if event.status != EventStatus.DRAWN.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Post-draw joining is only applicable after the Secret Santa draw has happened.",
        )

    event.post_draw_joining_enabled = enabled
    db.commit()
    db.refresh(event)
    return _to_event_summary(db, event, host_user.id)


def list_event_participants(
    db: Session,
    event_id: uuid.UUID,
    user_id: uuid.UUID,
) -> list[EventParticipantOut]:
    event = _get_event_or_404(db, event_id)
    _get_participant_or_403(db, event.id, user_id, allow_pending=True)

    participants = db.scalars(
        select(EventParticipant)
        .options(joinedload(EventParticipant.user))
        .where(
            EventParticipant.event_id == event.id,
            EventParticipant.status.in_(
                [ParticipantStatus.ACTIVE.value, ParticipantStatus.PENDING_REMATCH.value]
            ),
        )
        .order_by(EventParticipant.joined_at.asc())
    ).all()

    return [
        EventParticipantOut(
            id=p.id,
            user_id=p.user_id,
            name=p.user.name,
            city=p.user.city if p.user.show_city_to_participants else None,
            status=p.status,
            is_host=p.user_id == event.host_user_id,
            joined_late=p.joined_late,
            joined_at=p.joined_at,
        )
        for p in participants
    ]


def _execute_unified_rematch(
    db: Session,
    event: SecretSantaEvent,
    *,
    include_participant_ids: list[uuid.UUID],
    withdraw_participant_ids: list[uuid.UUID],
) -> RematchResponseOut:
    """Atomically compute and persist a minimum-change rematch for an already-locked event."""
    if event.status == EventStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Secret Santa event has already been completed. Assignments cannot be changed.",
        )
    if event.status != EventStatus.DRAWN.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Rematching is only available after the initial draw has happened.",
        )

    all_participants = list(
        db.scalars(
            select(EventParticipant)
            .where(EventParticipant.event_id == event.id)
            .order_by(EventParticipant.joined_at.asc())
        ).all()
    )
    by_id = {p.id: p for p in all_participants}

    current_active_ids = [
        p.id for p in all_participants if p.status == ParticipantStatus.ACTIVE.value
    ]
    withdraw_set = set(withdraw_participant_ids)
    include_set = set(include_participant_ids)

    if withdraw_set & include_set:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A participant cannot be both included and withdrawn in the same rematch.",
        )

    for wid in withdraw_set:
        p = by_id.get(wid)
        if p is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found in this event.")
        if p.user_id == event.host_user_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The event organizer cannot withdraw from their own event.",
            )
        if p.status != ParticipantStatus.ACTIVE.value:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only active participants can be withdrawn from the draw.",
            )

    for iid in include_set:
        p = by_id.get(iid)
        if p is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pending participant not found.")
        if p.status != ParticipantStatus.PENDING_REMATCH.value:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Participant is not awaiting rematch.",
            )

    target_active_ids = [pid for pid in current_active_ids if pid not in withdraw_set] + [
        pid for pid in include_participant_ids if pid in include_set
    ]
    if len(target_active_ids) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least 3 active participants are required to maintain a valid Secret Santa draw.",
        )

    current_assignments_rows = list(
        db.scalars(
            select(SecretSantaAssignment).where(
                SecretSantaAssignment.event_id == event.id,
                SecretSantaAssignment.is_current.is_(True),
            )
        ).all()
    )
    previous_assignments = {
        row.giver_participant_id: row.recipient_participant_id
        for row in current_assignments_rows
    }

    target_participants = [by_id[pid] for pid in target_active_ids]
    user_to_participant_id = {p.user_id: p.id for p in target_participants}
    target_set = set(target_active_ids)

    raw_restrictions = db.scalars(
        select(PairingRestriction).where(PairingRestriction.event_id == event.id)
    ).all()
    restriction_map: dict[uuid.UUID, set[uuid.UUID]] = {pid: set() for pid in target_active_ids}
    for r in raw_restrictions:
        if r.participant_id in target_set:
            restricted_pid = user_to_participant_id.get(r.restricted_user_id)
            if restricted_pid is not None and restricted_pid in target_set:
                restriction_map[r.participant_id].add(restricted_pid)

    try:
        rematch_result = rematch_secret_santa_assignments(
            current_active_ids=current_active_ids,
            target_active_ids=target_active_ids,
            previous_assignments=previous_assignments,
            restrictions=restriction_map,
        )
    except MatchingError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    now = datetime.now(timezone.utc)
    for wid in withdraw_set:
        p = by_id[wid]
        p.status = ParticipantStatus.WITHDRAWN.value
        p.removed_at = now
        db.execute(
            delete(PairingRestriction).where(
                PairingRestriction.event_id == event.id,
                or_(
                    PairingRestriction.participant_id == p.id,
                    PairingRestriction.restricted_user_id == p.user_id,
                ),
            )
        )

    for iid in include_set:
        by_id[iid].status = ParticipantStatus.ACTIVE.value

    max_version = (
        db.scalar(
            select(func.coalesce(func.max(SecretSantaAssignment.version), 0)).where(
                SecretSantaAssignment.event_id == event.id
            )
        )
        or 0
    )
    next_version = max_version + 1

    for row in current_assignments_rows:
        row.is_current = False

    for giver_pid, recipient_pid in rematch_result.assignments.items():
        db.add(
            SecretSantaAssignment(
                event_id=event.id,
                giver_participant_id=giver_pid,
                recipient_participant_id=recipient_pid,
                version=next_version,
                is_current=True,
            )
        )

    return RematchResponseOut(
        event_id=event.id,
        status=event.status,
        active_participant_count=len(target_active_ids),
        preserved_assignments_count=rematch_result.preserved_count,
        updated_assignments_count=rematch_result.changed_count,
        message=(
            f"Rematch completed! {rematch_result.preserved_count} existing assignment(s) preserved "
            f"and {rematch_result.changed_count} updated."
        ),
    )


def remove_participant(
    db: Session,
    event_id: uuid.UUID,
    participant_id: uuid.UUID,
    host_user: User,
) -> RemoveParticipantOut:
    # Lock the event row so concurrent draw & removal operations serialize cleanly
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
            detail="Only the event organizer can remove participants.",
        )

    if event.status == EventStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Secret Santa event has already been completed. Participants cannot be removed.",
        )
    if event.status not in (EventStatus.OPEN.value, EventStatus.DRAWN.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Participants cannot be removed in this event state.",
        )

    participant = db.scalar(
        select(EventParticipant).where(
            EventParticipant.id == participant_id,
            EventParticipant.event_id == event.id,
        )
    )
    if participant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Participant not found in this Secret Santa event.",
        )

    if participant.user_id == event.host_user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The event organizer cannot remove themselves from the event.",
        )

    if participant.status in (ParticipantStatus.REMOVED.value, ParticipantStatus.WITHDRAWN.value):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This participant has already been removed or withdrawn from the event.",
        )

    participant_name = participant.user.name

    if event.status == EventStatus.DRAWN.value:
        if participant.status == ParticipantStatus.PENDING_REMATCH.value:
            participant.status = ParticipantStatus.WITHDRAWN.value
            participant.removed_at = datetime.now(timezone.utc)
            db.execute(
                delete(PairingRestriction).where(
                    PairingRestriction.event_id == event.id,
                    or_(
                        PairingRestriction.participant_id == participant.id,
                        PairingRestriction.restricted_user_id == participant.user_id,
                    ),
                )
            )
            db.commit()
            remaining_count = (
                db.scalar(
                    select(func.count(EventParticipant.id)).where(
                        EventParticipant.event_id == event.id,
                        EventParticipant.status == ParticipantStatus.ACTIVE.value,
                    )
                )
                or 0
            )
            return RemoveParticipantOut(
                participant_id=participant.id,
                participant_name=participant_name,
                remaining_participant_count=remaining_count,
                message=f"{participant_name}'s pending post-draw join was cancelled.",
            )

        rematch_res = _execute_unified_rematch(
            db,
            event,
            include_participant_ids=[],
            withdraw_participant_ids=[participant.id],
        )
        db.commit()
        return RemoveParticipantOut(
            participant_id=participant.id,
            participant_name=participant_name,
            remaining_participant_count=rematch_res.active_participant_count,
            message=(
                f"{participant_name} has been withdrawn and affected assignments were rematched "
                f"({rematch_res.preserved_assignments_count} preserved, {rematch_res.updated_assignments_count} updated)."
            ),
        )
    participant.status = ParticipantStatus.REMOVED.value
    participant.removed_at = datetime.now(timezone.utc)

    # Remove pairing restrictions involving the dropped participant so they cannot affect matching
    db.execute(
        delete(PairingRestriction).where(
            PairingRestriction.event_id == event.id,
            or_(
                PairingRestriction.participant_id == participant.id,
                PairingRestriction.restricted_user_id == participant.user_id,
            ),
        )
    )

    db.commit()

    remaining_count = (
        db.scalar(
            select(func.count(EventParticipant.id)).where(
                EventParticipant.event_id == event.id,
                EventParticipant.status == ParticipantStatus.ACTIVE.value,
            )
        )
        or 0
    )

    message = f"{participant_name} has been removed from the event."
    if remaining_count < 3:
        message += (
            f" Note: only {remaining_count} active participant(s) remain; "
            "at least 3 are required before you can start the draw."
        )

    return RemoveParticipantOut(
        participant_id=participant.id,
        participant_name=participant_name,
        remaining_participant_count=remaining_count,
        message=message,
    )


def leave_event(db: Session, event_id: uuid.UUID, user_id: uuid.UUID) -> None:
    event = db.scalar(
        select(SecretSantaEvent)
        .where(SecretSantaEvent.id == event_id)
        .with_for_update()
    )
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Secret Santa event not found.")
    participant = _get_participant_or_403(db, event.id, user_id, allow_pending=True)

    if event.host_user_id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The event host cannot leave their own event.",
        )

    if event.status == EventStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot leave an event after it has been completed.",
        )

    if event.status == EventStatus.OPEN.value:
        db.delete(participant)
        db.commit()
        return

    if event.status == EventStatus.DRAWN.value:
        if participant.status == ParticipantStatus.PENDING_REMATCH.value:
            db.delete(participant)
            db.commit()
            return
        _execute_unified_rematch(
            db,
            event,
            include_participant_ids=[],
            withdraw_participant_ids=[participant.id],
        )
        db.commit()
        return

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Cannot leave event in its current state.",
    )


def finalize_post_draw_join(db: Session, event_id: uuid.UUID, user_id: uuid.UUID) -> RematchResponseOut:
    event = db.scalar(
        select(SecretSantaEvent)
        .where(SecretSantaEvent.id == event_id)
        .with_for_update()
    )
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Secret Santa event not found.")

    participant = _get_participant_or_403(db, event.id, user_id, allow_pending=True)
    if participant.status != ParticipantStatus.PENDING_REMATCH.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You are already an active participant in the Secret Santa draw.",
        )

    result = _execute_unified_rematch(
        db,
        event,
        include_participant_ids=[participant.id],
        withdraw_participant_ids=[],
    )
    db.commit()
    return result


def rematch_event(
    db: Session,
    event_id: uuid.UUID,
    host_user: User,
    payload: RematchRequest,
) -> RematchResponseOut:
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
            detail="Only the event organizer can run a rematch.",
        )

    include_ids: list[uuid.UUID] = []
    if payload.include_pending:
        include_ids = list(
            db.scalars(
                select(EventParticipant.id)
                .where(
                    EventParticipant.event_id == event.id,
                    EventParticipant.status == ParticipantStatus.PENDING_REMATCH.value,
                )
                .order_by(EventParticipant.joined_at.asc())
            ).all()
        )

    if not include_ids and not payload.withdraw_participant_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No pending joins or participant withdrawals specified for rematch.",
        )

    result = _execute_unified_rematch(
        db,
        event,
        include_participant_ids=include_ids,
        withdraw_participant_ids=payload.withdraw_participant_ids,
    )
    db.commit()
    return result


def _can_edit_wishlist_or_restrictions(event: SecretSantaEvent, participant: EventParticipant) -> bool:
    if event.status == EventStatus.OPEN.value:
        return True
    if event.status == EventStatus.DRAWN.value and participant.status == ParticipantStatus.PENDING_REMATCH.value:
        return True
    return False


def list_my_wishlist(db: Session, event_id: uuid.UUID, user_id: uuid.UUID) -> list[WishlistItemOut]:
    event = _get_event_or_404(db, event_id)
    participant = _get_participant_or_403(db, event.id, user_id, allow_pending=True)

    items = db.scalars(
        select(ParticipantWishlistItem)
        .where(
            ParticipantWishlistItem.event_id == event.id,
            ParticipantWishlistItem.participant_id == participant.id,
        )
        .order_by(ParticipantWishlistItem.created_at.asc())
    ).all()
    return [WishlistItemOut.model_validate(item) for item in items]


def add_wishlist_item(
    db: Session,
    event_id: uuid.UUID,
    user_id: uuid.UUID,
    payload: WishlistItemCreateRequest,
) -> WishlistItemOut:
    event = _get_event_or_404(db, event_id)
    participant = _get_participant_or_403(db, event.id, user_id, allow_pending=True)

    if not _can_edit_wishlist_or_restrictions(event, participant):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Wishlists are locked after the Secret Santa draw has started.",
        )

    item = ParticipantWishlistItem(
        event_id=event.id,
        participant_id=participant.id,
        item_name=payload.item_name,
        description=payload.description,
        product_url=payload.product_url,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return WishlistItemOut.model_validate(item)


def update_wishlist_item(
    db: Session,
    event_id: uuid.UUID,
    item_id: uuid.UUID,
    user_id: uuid.UUID,
    payload: WishlistItemUpdateRequest,
) -> WishlistItemOut:
    event = _get_event_or_404(db, event_id)
    participant = _get_participant_or_403(db, event.id, user_id, allow_pending=True)

    if not _can_edit_wishlist_or_restrictions(event, participant):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Wishlists are locked after the Secret Santa draw has started.",
        )

    item = db.scalar(
        select(ParticipantWishlistItem).where(
            ParticipantWishlistItem.id == item_id,
            ParticipantWishlistItem.event_id == event.id,
            ParticipantWishlistItem.participant_id == participant.id,
        )
    )
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wishlist item not found.")

    if payload.item_name is not None:
        item.item_name = payload.item_name
    if "description" in payload.model_fields_set:
        item.description = payload.description
    if "product_url" in payload.model_fields_set:
        item.product_url = payload.product_url

    db.commit()
    db.refresh(item)
    return WishlistItemOut.model_validate(item)


def delete_wishlist_item(
    db: Session,
    event_id: uuid.UUID,
    item_id: uuid.UUID,
    user_id: uuid.UUID,
) -> None:
    event = _get_event_or_404(db, event_id)
    participant = _get_participant_or_403(db, event.id, user_id, allow_pending=True)

    if not _can_edit_wishlist_or_restrictions(event, participant):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Wishlists are locked after the Secret Santa draw has started.",
        )

    item = db.scalar(
        select(ParticipantWishlistItem).where(
            ParticipantWishlistItem.id == item_id,
            ParticipantWishlistItem.event_id == event.id,
            ParticipantWishlistItem.participant_id == participant.id,
        )
    )
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wishlist item not found.")

    db.delete(item)
    db.commit()


def list_my_restrictions(
    db: Session,
    event_id: uuid.UUID,
    user_id: uuid.UUID,
) -> list[RestrictionOut]:
    event = _get_event_or_404(db, event_id)
    participant = _get_participant_or_403(db, event.id, user_id, allow_pending=True)

    restrictions = db.scalars(
        select(PairingRestriction)
        .options(joinedload(PairingRestriction.restricted_user))
        .where(
            PairingRestriction.event_id == event.id,
            PairingRestriction.participant_id == participant.id,
        )
        .order_by(PairingRestriction.created_at.asc())
    ).all()

    return [
        RestrictionOut(
            id=r.id,
            event_id=r.event_id,
            restricted_user_id=r.restricted_user_id,
            restricted_user_name=r.restricted_user.name,
            created_at=r.created_at,
        )
        for r in restrictions
    ]


def add_restriction(
    db: Session,
    event_id: uuid.UUID,
    user_id: uuid.UUID,
    restricted_user_id: uuid.UUID,
) -> RestrictionOut:
    event = _get_event_or_404(db, event_id)
    participant = _get_participant_or_403(db, event.id, user_id, allow_pending=True)

    if not _can_edit_wishlist_or_restrictions(event, participant):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Pairing restrictions are locked after the Secret Santa draw has started.",
        )

    if restricted_user_id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot add a pairing restriction against yourself.",
        )

    target_participant = db.scalar(
        select(EventParticipant)
        .options(joinedload(EventParticipant.user))
        .where(
            EventParticipant.event_id == event.id,
            EventParticipant.user_id == restricted_user_id,
            EventParticipant.status.in_(
                [ParticipantStatus.ACTIVE.value, ParticipantStatus.PENDING_REMATCH.value]
            ),
        )
    )
    if target_participant is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The selected user is not an active participant in this event.",
        )

    restriction = PairingRestriction(
        event_id=event.id,
        participant_id=participant.id,
        restricted_user_id=restricted_user_id,
    )
    db.add(restriction)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This pairing restriction already exists.",
        ) from exc

    db.refresh(restriction)
    return RestrictionOut(
        id=restriction.id,
        event_id=restriction.event_id,
        restricted_user_id=restriction.restricted_user_id,
        restricted_user_name=target_participant.user.name,
        created_at=restriction.created_at,
    )


def delete_restriction(
    db: Session,
    event_id: uuid.UUID,
    restriction_id: uuid.UUID,
    user_id: uuid.UUID,
) -> None:
    event = _get_event_or_404(db, event_id)
    participant = _get_participant_or_403(db, event.id, user_id, allow_pending=True)

    if not _can_edit_wishlist_or_restrictions(event, participant):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Pairing restrictions are locked after the Secret Santa draw has started.",
        )

    restriction = db.scalar(
        select(PairingRestriction).where(
            PairingRestriction.id == restriction_id,
            PairingRestriction.event_id == event.id,
            PairingRestriction.participant_id == participant.id,
        )
    )
    if restriction is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Restriction not found.")

    db.delete(restriction)
    db.commit()


def run_event_draw(db: Session, event_id: uuid.UUID, host_user: User) -> DrawResponseOut:
    # Lock the event row to guarantee atomic, single-execution draw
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
            detail="Only the event host can initiate the Secret Santa draw.",
        )

    if event.status != EventStatus.OPEN.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The Secret Santa draw has already been completed for this event.",
        )

    participants = db.scalars(
        select(EventParticipant).where(
            EventParticipant.event_id == event.id,
            EventParticipant.status == ParticipantStatus.ACTIVE.value,
        )
    ).all()

    if len(participants) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least 3 participants are required to start the Secret Santa draw.",
        )

    user_to_participant_id = {p.user_id: p.id for p in participants}
    participant_ids = [p.id for p in participants]

    raw_restrictions = db.scalars(
        select(PairingRestriction).where(PairingRestriction.event_id == event.id)
    ).all()

    restriction_map: dict[uuid.UUID, set[uuid.UUID]] = {pid: set() for pid in participant_ids}
    for r in raw_restrictions:
        restricted_pid = user_to_participant_id.get(r.restricted_user_id)
        if restricted_pid is not None and r.participant_id in restriction_map:
            restriction_map[r.participant_id].add(restricted_pid)

    try:
        assignments = generate_secret_santa_assignments(participant_ids, restriction_map)
    except MatchingError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    for giver_pid, recipient_pid in assignments.items():
        db.add(
            SecretSantaAssignment(
                event_id=event.id,
                giver_participant_id=giver_pid,
                recipient_participant_id=recipient_pid,
            )
        )

    event.status = EventStatus.DRAWN.value
    db.commit()

    return DrawResponseOut(
        event_id=event.id,
        status=event.status,
        participant_count=len(participants),
        message="Secret Santa assignments have been generated! Each participant can now view their private match.",
    )


def complete_event(db: Session, event_id: uuid.UUID, host_user: User) -> EventSummaryOut:
    event = db.scalar(
        select(SecretSantaEvent)
        .options(joinedload(SecretSantaEvent.host_user))
        .where(SecretSantaEvent.id == event_id)
        .with_for_update(of=SecretSantaEvent)
    )
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Secret Santa event not found.")
    if event.host_user_id != host_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the event organizer can mark the exchange as completed.",
        )
    if event.status == EventStatus.COMPLETED.value:
        return _to_event_summary(db, event, host_user.id)
    if event.status != EventStatus.DRAWN.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The Secret Santa draw must be completed before marking the exchange as completed.",
        )

    event.status = EventStatus.COMPLETED.value
    db.commit()
    db.refresh(event)
    return _to_event_summary(db, event, host_user.id)


def get_my_assignment(db: Session, event_id: uuid.UUID, user_id: uuid.UUID) -> MyAssignmentOut:
    event = _get_event_or_404(db, event_id)
    participant = _get_participant_or_403(db, event.id, user_id)

    if event.status not in (EventStatus.DRAWN.value, EventStatus.COMPLETED.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The Secret Santa draw has not been started yet.",
        )

    assignment = db.scalar(
        select(SecretSantaAssignment).where(
            SecretSantaAssignment.event_id == event.id,
            SecretSantaAssignment.giver_participant_id == participant.id,
            SecretSantaAssignment.is_current.is_(True),
        )
    )
    if assignment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Your assignment could not be found for this event.",
        )

    recipient_participant = db.scalar(
        select(EventParticipant)
        .options(joinedload(EventParticipant.user))
        .where(EventParticipant.id == assignment.recipient_participant_id)
    )
    if recipient_participant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned recipient could not be found.",
        )

    wishlist_items = db.scalars(
        select(ParticipantWishlistItem)
        .where(
            ParticipantWishlistItem.event_id == event.id,
            ParticipantWishlistItem.participant_id == recipient_participant.id,
        )
        .order_by(ParticipantWishlistItem.created_at.asc())
    ).all()

    return MyAssignmentOut(
        event_id=event.id,
        event_name=event.name,
        budget=event.budget,
        currency=event.currency,
        exchange_date=event.exchange_date,
        recipient_user_id=recipient_participant.user_id,
        recipient_name=recipient_participant.user.name,
        recipient_city=(
            recipient_participant.user.city
            if recipient_participant.user.show_city_to_participants
            else None
        ),
        recipient_wishlist=[WishlistItemOut.model_validate(item) for item in wishlist_items],
    )
