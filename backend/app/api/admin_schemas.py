"""Administration request and response contracts."""

from datetime import datetime
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    StrictBool,
    field_validator,
    model_validator,
)

from app.auth.user_service import normalize_email


UserRole = Literal[
    "admin",
    "analyst",
    "viewer",
]

ManagedResourceType = Literal[
    "source",
    "sql_table",
    "document",
    "dataset",
]


class CreateUserRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        hide_input_in_errors=True,
    )

    email: str = Field(
        min_length=3,
        max_length=254,
    )

    password: SecretStr = Field(
        min_length=12,
        max_length=1024,
    )

    role: UserRole = "viewer"

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:

        if any(
            ord(character) < 32 or ord(character) == 127
            for character in value
        ):
            raise ValueError("Invalid email address.")

        return normalize_email(value)


class UpdateUserRequest(BaseModel):

    model_config = ConfigDict(extra="forbid")

    role: UserRole | None = None

    is_active: StrictBool | None = None

    @model_validator(mode="after")
    def validate_changes(self):

        if (
            self.role is None
            and self.is_active is None
        ):
            raise ValueError(
                "At least one account change is required."
            )

        return self


class ManagedUser(BaseModel):

    model_config = ConfigDict(
        from_attributes=True,
    )

    id: str

    email: str

    role: UserRole

    is_active: bool

    created_at: datetime


class UserListResponse(BaseModel):

    users: list[ManagedUser]

    limit: int

    offset: int

    has_more: bool


class ManagedResource(BaseModel):

    id: str

    resource_type: ManagedResourceType

    name: str

    owner_id: str

    owner_email: str

    grant_count: int = Field(ge=0)


class ResourceListResponse(BaseModel):

    resources: list[ManagedResource]

    limit: int

    offset: int

    has_more: bool


class ManagedGrant(BaseModel):

    resource_id: str

    user_id: str

    user_email: str

    user_role: UserRole

    user_is_active: bool


class GrantListResponse(BaseModel):

    resource_id: str

    grants: list[ManagedGrant]

    limit: int

    offset: int

    has_more: bool


class RevokeGrantResponse(BaseModel):

    resource_id: str

    user_id: str

    revoked: bool
