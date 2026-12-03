import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api import (
    admin,
    ai,
    auth,
    billing,
    booking,
    catalog,
    hr,
    inventory,
    orders,
    shop,
    tasks,
    telegram,
    users,
)
from app.bot import runtime
from app.core.config import get_settings
from app.services import booking_reminders, platform_grace
from app.services.media import media_root


@asynccontextmanager
async def lifespan(_: FastAPI):
    s = get_settings()
    if s.env != "dev" and (s.secret_key == "change-me" or len(s.secret_key) < 32):
        raise RuntimeError("SECRET_KEY production uchun kamida 32 belgili tasodifiy qator bo'lishi kerak")
    runtime.setup()
    # Muddatli ogohlantirishlar (soatiga bir tekshiruv)
    grace = asyncio.create_task(platform_grace.run())
    reminders = asyncio.create_task(booking_reminders.run())
    yield
    grace.cancel()
    reminders.cancel()
    await runtime.close_all()


app = FastAPI(title="Tezdukon API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (admin, ai, auth, billing, booking, catalog, inventory, orders, hr, tasks, users, shop, telegram):
    app.include_router(r.router)


# Production'da nginx /media/ ni shu yerga proxy qiladi va keshlaydi
app.mount("/media", StaticFiles(directory=media_root()), name="media")


@app.get("/api/health")
async def health():
    return {"ok": True}
