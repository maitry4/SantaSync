from datetime import datetime
import uuid

from pydantic import BaseModel, ConfigDict


class WishlistOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_user_id: uuid.UUID
    title: str
    description: str
    address: str
    image_path: str | None
    created_at: datetime
    updated_at: datetime
