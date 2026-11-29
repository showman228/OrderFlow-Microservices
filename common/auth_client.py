from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from httpx import RequestError
from pydantic import BaseModel, PositiveInt, ValidationError


class Identity(BaseModel):
    id: PositiveInt


security = HTTPBasic(auto_error=False)


async def get_storefront_identity(
    request: Request,
    credentials: Annotated[HTTPBasicCredentials | None, Depends(security)],
) -> Identity:
    if credentials is None:
        raise HTTPException(401, "Sign in to continue")

    try:
        response = await request.app.state.identity_client.get(
            "/users/me", auth=(credentials.username, credentials.password)
        )
        if response.status_code in (401, 404):
            raise HTTPException(401, "Invalid credentials")
        if response.status_code != 200:
            raise HTTPException(503, "User service unavailable")
        return Identity.model_validate_json(response.content)
    except (RequestError, ValidationError) as exc:
        raise HTTPException(503, "User service unavailable") from exc


StorefrontIdentity = Annotated[Identity, Depends(get_storefront_identity)]


def require_owner(owner_id: int, identity: Identity) -> None:
    if owner_id != identity.id:
        raise HTTPException(404, "Resource not found")
