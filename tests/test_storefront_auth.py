import httpx
import pytest
from fastapi import FastAPI

from common.auth_client import StorefrontIdentity, require_owner


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("credentials", "owner_id", "expected"),
    [(None, 7, 401), (("buyer", "secret"), 9, 404), (("buyer", "secret"), 7, 200)],
)
async def test_storefront_identity_checks_resource_ownership(credentials: tuple[str, str] | None, owner_id: int, expected: int) -> None:
    app = FastAPI()

    @app.get("/resource/{resource_owner}")
    async def read_resource(resource_owner: int, identity: StorefrontIdentity) -> dict[str, int]:
        require_owner(resource_owner, identity)
        return {"owner_id": identity.id}

    def user_service(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/users/me"
        assert request.headers["Authorization"].startswith("Basic ")
        return httpx.Response(200, json={"id": 7})

    async with (
        httpx.AsyncClient(transport=httpx.MockTransport(user_service), base_url="http://identity.test") as identity_client,
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://app.test") as web,
    ):
        app.state.identity_client = identity_client
        response = await web.get(f"/resource/{owner_id}", auth=credentials)

    assert response.status_code == expected
