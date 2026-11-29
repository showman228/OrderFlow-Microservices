from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, status

from httpx import HTTPError


from common.auth_client import StorefrontIdentity, require_owner
from order_service.app.api_clients.payment_client import PaymentResponse
from order_service.app.deps import CatalogClientDep, OrderProducerDep, SessionDep, CacheDep, PaymentClientDep
from order_service.app.schemas.order import (
    OrderCreate, OrderResponse, OrderUpdate, StorefrontOrderCreate,
)
from order_service.app.services.order_services import OrderService

router = APIRouter(
    prefix="/orders",
    tags=["Orders"]
)

OrderIdPath = Annotated[int, Path(ge=1, description="Order id")]
UserIdPath = Annotated[int, Path(ge=1, description="User id")]


@router.get("/", status_code=status.HTTP_200_OK, response_model=list[OrderResponse])
async def get_all_orders(
    db: SessionDep, catalog_client: CatalogClientDep, payment_client: PaymentClientDep, cache: CacheDep
) -> list[OrderResponse]:
    service = OrderService(db, catalog_client, payment_client, cache)
    return await service.get_all()


@router.get(
    "/users/{user_id}",
    status_code=status.HTTP_200_OK,
    response_model=list[OrderResponse],
)
async def get_by_user_id(
    user_id: UserIdPath, db: SessionDep, catalog_client: CatalogClientDep, payment_client: PaymentClientDep, cache: CacheDep
) -> list[OrderResponse]:
    service = OrderService(db, catalog_client, payment_client, cache)
    return await service.get_by_user_id(user_id)


@router.get(
    "/status/{order_status}",
    status_code=status.HTTP_200_OK,
    response_model=list[OrderResponse],
)
async def get_by_status(
    order_status: str, db: SessionDep, catalog_client: CatalogClientDep, payment_client: PaymentClientDep, cache: CacheDep
) -> list[OrderResponse]:
    service = OrderService(db, catalog_client, payment_client, cache)
    return await service.get_by_status(order_status)


@router.get("/{order_id}", status_code=status.HTTP_200_OK, response_model=OrderResponse)
async def get_by_id(
    order_id: OrderIdPath, db: SessionDep, catalog_client: CatalogClientDep, payment_client: PaymentClientDep, cache: CacheDep
) -> OrderResponse:
    service = OrderService(db, catalog_client, payment_client, cache)
    return await service.get_by_id(order_id)


@router.post("", status_code=status.HTTP_201_CREATED, response_model=OrderResponse)
async def create_order(
    order_data: OrderCreate, db: SessionDep, catalog_client: CatalogClientDep, payment_client: PaymentClientDep, cache: CacheDep, producer: OrderProducerDep
) -> OrderResponse:
    service = OrderService(db, catalog_client, payment_client, cache)
    return await service.create(order_data, producer)


@router.patch("/{order_id}", status_code=status.HTTP_200_OK, response_model=OrderResponse)
async def update_order(
    order_id: OrderIdPath, order_data: OrderUpdate, db: SessionDep, catalog_client: CatalogClientDep, payment_client: PaymentClientDep, cache: CacheDep
) -> OrderResponse:
    service = OrderService(db, catalog_client, payment_client, cache)
    return await service.update(order_id, order_data)


@router.delete("/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_order(
    order_id: OrderIdPath, db: SessionDep, catalog_client: CatalogClientDep, payment_client: PaymentClientDep, cache: CacheDep
) -> None:
    service = OrderService(db, catalog_client, payment_client, cache)
    await service.delete(order_id)


storefront_router = APIRouter(prefix="/store/orders", tags=["Storefront orders"])


@storefront_router.get("", response_model=list[OrderResponse])
async def list_my_orders(
    owner: StorefrontIdentity, db: SessionDep, catalog_client: CatalogClientDep,
    payment_client: PaymentClientDep, cache: CacheDep,
) -> list[OrderResponse]:
    return await OrderService(db, catalog_client, payment_client, cache).get_by_user_id(owner.id)


@storefront_router.get("/{order_id}", response_model=OrderResponse)
async def read_my_order(
    order_id: OrderIdPath, owner: StorefrontIdentity, db: SessionDep,
    catalog_client: CatalogClientDep, payment_client: PaymentClientDep, cache: CacheDep,
) -> OrderResponse:
    order = await OrderService(db, catalog_client, payment_client, cache).get_by_id(order_id)
    require_owner(order.user_id, owner)
    return order


@storefront_router.post("", status_code=status.HTTP_201_CREATED, response_model=OrderResponse)
async def create_my_order(
    payload: StorefrontOrderCreate, owner: StorefrontIdentity, db: SessionDep,
    catalog_client: CatalogClientDep, payment_client: PaymentClientDep, cache: CacheDep,
    producer: OrderProducerDep,
) -> OrderResponse:
    service = OrderService(db, catalog_client, payment_client, cache)
    return await service.create(OrderCreate(user_id=owner.id, items=payload.items), producer)


@storefront_router.post("/{order_id}/payment", response_model=PaymentResponse)
async def prepare_my_payment(
    order_id: OrderIdPath, owner: StorefrontIdentity, db: SessionDep,
    catalog_client: CatalogClientDep, payment_client: PaymentClientDep, cache: CacheDep,
) -> PaymentResponse:
    order = await OrderService(db, catalog_client, payment_client, cache).get_by_id(order_id)
    require_owner(order.user_id, owner)
    try:
        return await payment_client.create_payment(order.id, owner.id, order.total_price)
    except HTTPError as exc:
        raise HTTPException(503, "Payment service unavailable") from exc
