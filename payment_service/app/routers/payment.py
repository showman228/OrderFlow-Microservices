from typing import Annotated

from fastapi import APIRouter, Path, status

from common.auth_client import StorefrontIdentity, require_owner
from payment_service.app.deps import ProducerDep, SessionDep
from payment_service.app.schemas.payment import PaymentCreate, PaymentResponse
from payment_service.app.services.payment_service import PaymentService

router = APIRouter(
    prefix="/payments",
    tags=["Payment"],
)

PaymentIdPath = Annotated[int, Path(ge=1, description="Payment id")]
UserIdPath = Annotated[int, Path(ge=1, description="User id")]
OrderIdPath = Annotated[int, Path(ge=1, description="Order id")]


@router.get("/", response_model=list[PaymentResponse], status_code=status.HTTP_200_OK)
async def get_all(db: SessionDep) -> list[PaymentResponse]:
    return await PaymentService(db).get_all_payments()


@router.get(
    "/{payment_id}", response_model=PaymentResponse, status_code=status.HTTP_200_OK
)
async def get_by_payment_id(
    payment_id: PaymentIdPath, db: SessionDep
) -> PaymentResponse:
    return await PaymentService(db).get_by_id(payment_id)


@router.get(
    "/users/{user_id}",
    response_model=list[PaymentResponse],
    status_code=status.HTTP_200_OK,
)
async def get_by_user_id(user_id: UserIdPath, db: SessionDep) -> list[PaymentResponse]:
    return await PaymentService(db).get_by_user_id(user_id)


@router.get(
    "/orders/{order_id}", response_model=PaymentResponse, status_code=status.HTTP_200_OK
)
async def get_by_order_id(
    order_id: OrderIdPath, db: SessionDep
) -> PaymentResponse:
    return await PaymentService(db).get_by_order_id(order_id)


@router.post(
    "/create", response_model=PaymentResponse, status_code=status.HTTP_201_CREATED
)
async def create(payment_data: PaymentCreate, db: SessionDep) -> PaymentResponse:
    return await PaymentService(db).create(payment_data)


@router.post(
    "/{payment_id}/pay", response_model=PaymentResponse, status_code=status.HTTP_200_OK
)
async def pay(
    payment_id: PaymentIdPath, db: SessionDep, producer: ProducerDep
) -> PaymentResponse:
    return await PaymentService(db).pay(payment_id, producer)


@router.post(
    "/{payment_id}/fail", response_model=PaymentResponse, status_code=status.HTTP_200_OK
)
async def fail(
    payment_id: PaymentIdPath, db: SessionDep, producer: ProducerDep
) -> PaymentResponse:
    return await PaymentService(db).fail(payment_id, producer)


@router.post(
    "/{payment_id}/cancel",
    response_model=PaymentResponse,
    status_code=status.HTTP_200_OK,
)
async def cancel(
    payment_id: PaymentIdPath, db: SessionDep, producer: ProducerDep
) -> PaymentResponse:
    return await PaymentService(db).cancel(payment_id, producer)


storefront_router = APIRouter(prefix="/store/payments", tags=["Storefront payments"])


@storefront_router.get("/orders/{order_id}", response_model=PaymentResponse)
async def read_my_payment(
    order_id: OrderIdPath, owner: StorefrontIdentity, db: SessionDep,
) -> PaymentResponse:
    payment = await PaymentService(db).get_by_order_id(order_id)
    require_owner(payment.user_id, owner)
    return payment


@storefront_router.post("/{payment_id}/pay", response_model=PaymentResponse)
async def pay_my_order(
    payment_id: PaymentIdPath, owner: StorefrontIdentity, db: SessionDep, producer: ProducerDep,
) -> PaymentResponse:
    service = PaymentService(db)
    payment = await service.get_by_id(payment_id)
    require_owner(payment.user_id, owner)
    return await service.pay(payment_id, producer)
