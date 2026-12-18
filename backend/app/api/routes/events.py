import uuid

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.api.deps import bearer_scheme, get_current_user
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.user import User
from app.schemas.event import (
    DrawResponseOut,
    EventCreateRequest,
    EventInvitePreviewOut,
    EventJoinRequest,
    EventLateJoiningUpdateRequest,
    EventParticipantOut,
    EventPostDrawJoiningUpdateRequest,
    EventSummaryOut,
    MyAssignmentOut,
    RematchRequest,
    RematchResponseOut,
    RemoveParticipantOut,
    RestrictionCreateRequest,
    RestrictionOut,
    WishlistItemCreateRequest,
    WishlistItemOut,
    WishlistItemUpdateRequest,
)
from app.services import event_service
from app.services.auth_provider import get_auth_provider
from app.services.user_service import get_or_create_user_from_identity

router = APIRouter(prefix="/events", tags=["events"])


def get_optional_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User | None:
    token: str | None = None
    if credentials and credentials.scheme.lower() == "bearer" and credentials.credentials:
        token = credentials.credentials
    else:
        token = request.cookies.get(settings.AUTH_COOKIE_NAME)

    if not token:
        return None

    try:
        provider = get_auth_provider(settings)
        identity = provider.verify_token(token)
        return get_or_create_user_from_identity(db=db, identity=identity, settings=settings)
    except Exception:
        return None


@router.post("", response_model=EventSummaryOut, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EventSummaryOut:
    return event_service.create_event(db=db, host_user=current_user, payload=payload)


@router.get("", response_model=list[EventSummaryOut])
def list_my_events(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[EventSummaryOut]:
    return event_service.list_user_events(db=db, user_id=current_user.id)


@router.post("/join", response_model=EventSummaryOut)
def join_event(
    payload: EventJoinRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EventSummaryOut:
    return event_service.join_event_by_code(db=db, user=current_user, invite_code=payload.invite_code)


@router.get("/invite/{invite_code}", response_model=EventInvitePreviewOut)
def preview_invite(
    invite_code: str,
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> EventInvitePreviewOut:
    return event_service.get_invite_preview(db=db, invite_code=invite_code, current_user=current_user)


@router.get("/{event_id}", response_model=EventSummaryOut)
def get_event(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EventSummaryOut:
    return event_service.get_event_details(db=db, event_id=event_id, user_id=current_user.id)


@router.patch("/{event_id}/late-joining", response_model=EventSummaryOut)
def set_late_joining(
    event_id: uuid.UUID,
    payload: EventLateJoiningUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EventSummaryOut:
    return event_service.update_late_joining(
        db=db,
        event_id=event_id,
        enabled=payload.late_joining_enabled,
        host_user=current_user,
    )


@router.patch("/{event_id}/post-draw-joining", response_model=EventSummaryOut)
def set_post_draw_joining(
    event_id: uuid.UUID,
    payload: EventPostDrawJoiningUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EventSummaryOut:
    return event_service.update_post_draw_joining(
        db=db,
        event_id=event_id,
        enabled=payload.post_draw_joining_enabled,
        host_user=current_user,
    )


@router.post("/{event_id}/post-draw-finalize", response_model=RematchResponseOut)
def finalize_post_draw_join(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RematchResponseOut:
    return event_service.finalize_post_draw_join(
        db=db,
        event_id=event_id,
        user_id=current_user.id,
    )


@router.post("/{event_id}/rematch", response_model=RematchResponseOut)
def rematch_event(
    event_id: uuid.UUID,
    payload: RematchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RematchResponseOut:
    return event_service.rematch_event(
        db=db,
        event_id=event_id,
        host_user=current_user,
        payload=payload,
    )


@router.get("/{event_id}/participants", response_model=list[EventParticipantOut])
def list_participants(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[EventParticipantOut]:
    return event_service.list_event_participants(db=db, event_id=event_id, user_id=current_user.id)


@router.delete("/{event_id}/participants/{participant_id}", response_model=RemoveParticipantOut)
def remove_participant(
    event_id: uuid.UUID,
    participant_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RemoveParticipantOut:
    return event_service.remove_participant(
        db=db,
        event_id=event_id,
        participant_id=participant_id,
        host_user=current_user,
    )


@router.post("/{event_id}/leave", status_code=status.HTTP_204_NO_CONTENT)
def leave_event(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    event_service.leave_event(db=db, event_id=event_id, user_id=current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{event_id}/wishlist", response_model=list[WishlistItemOut])
def get_my_wishlist(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[WishlistItemOut]:
    return event_service.list_my_wishlist(db=db, event_id=event_id, user_id=current_user.id)


@router.post("/{event_id}/wishlist", response_model=WishlistItemOut, status_code=status.HTTP_201_CREATED)
def add_wishlist_item(
    event_id: uuid.UUID,
    payload: WishlistItemCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WishlistItemOut:
    return event_service.add_wishlist_item(db=db, event_id=event_id, user_id=current_user.id, payload=payload)


@router.patch("/{event_id}/wishlist/{item_id}", response_model=WishlistItemOut)
def update_wishlist_item(
    event_id: uuid.UUID,
    item_id: uuid.UUID,
    payload: WishlistItemUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WishlistItemOut:
    return event_service.update_wishlist_item(
        db=db,
        event_id=event_id,
        item_id=item_id,
        user_id=current_user.id,
        payload=payload,
    )


@router.delete("/{event_id}/wishlist/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_wishlist_item(
    event_id: uuid.UUID,
    item_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    event_service.delete_wishlist_item(db=db, event_id=event_id, item_id=item_id, user_id=current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{event_id}/restrictions", response_model=list[RestrictionOut])
def get_my_restrictions(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[RestrictionOut]:
    return event_service.list_my_restrictions(db=db, event_id=event_id, user_id=current_user.id)


@router.post("/{event_id}/restrictions", response_model=RestrictionOut, status_code=status.HTTP_201_CREATED)
def add_restriction(
    event_id: uuid.UUID,
    payload: RestrictionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RestrictionOut:
    return event_service.add_restriction(
        db=db,
        event_id=event_id,
        user_id=current_user.id,
        restricted_user_id=payload.restricted_user_id,
    )


@router.delete("/{event_id}/restrictions/{restriction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_restriction(
    event_id: uuid.UUID,
    restriction_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    event_service.delete_restriction(
        db=db,
        event_id=event_id,
        restriction_id=restriction_id,
        user_id=current_user.id,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{event_id}/draw", response_model=DrawResponseOut)
def start_draw(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DrawResponseOut:
    return event_service.run_event_draw(db=db, event_id=event_id, host_user=current_user)


@router.post("/{event_id}/complete", response_model=EventSummaryOut)
def complete_event(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EventSummaryOut:
    return event_service.complete_event(db=db, event_id=event_id, host_user=current_user)


@router.get("/{event_id}/my-assignment", response_model=MyAssignmentOut)
def get_my_assignment(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MyAssignmentOut:
    return event_service.get_my_assignment(db=db, event_id=event_id, user_id=current_user.id)
