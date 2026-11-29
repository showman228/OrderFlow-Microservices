import httpx

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from payment_service.app.database import init_db
from payment_service.app.config import settings
from payment_service.app.routers.payment import router as payment_router, storefront_router
from payment_service.app.producer import PaymentProducer


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    # подключаемся к rabbitMQ
    producer = PaymentProducer(settings.RABBIT_MQ_URL, settings.payment_exchange_name)
    await producer.connect()
    app.state.payment_producer = producer
    async with httpx.AsyncClient(base_url=settings.USER_SERVICE_URL, timeout=5) as client:
        app.state.identity_client = client
        yield
    await producer.close()


app = FastAPI(title=settings.APP_NAME, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(payment_router)
app.include_router(storefront_router)

@app.get("/")
async def main():
    return {"message": "Welcome to Payment-Service", "docs": "/docs"}


@app.get("/health")
async def health():
    return {"status": "200"}
