import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .core.config import get_settings
from .core.errors import register_error_handlers
from .core.rate_limit import RateLimitMiddleware
from .db.session import Base, engine, SessionLocal
from . import models  # noqa: F401  (register tables)
from .services.plans import ensure_plans
from .api import auth, org, dashboard, menu, orders, kitchen, inventory, purchases
from .api import finance, customers, public, reports, ai, superadmin, subscription, ws

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("easybillz")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        ensure_plans(db)
    finally:
        db.close()
    log.info("EasyBillz backend ready (env=%s)", get_settings().environment)
    yield


app = FastAPI(title="EasyBillz API", version="1.0.0", lifespan=lifespan,
              description="Restaurant management SaaS — POS, kitchen, inventory, purchases, CRM, reports, AI.")
app.add_middleware(CORSMiddleware, allow_origins=get_settings().cors_list,
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.add_middleware(RateLimitMiddleware)
register_error_handlers(app)

for module in (auth, org, dashboard, menu, orders, kitchen, inventory, purchases,
               finance, customers, public, reports, ai, superadmin, subscription):
    app.include_router(module.router, prefix="/api")
app.include_router(ws.router)  # /ws/kitchen, /ws/orders (contract paths, no /api prefix)


@app.get("/health")
def health():
    return {"status": "ok", "service": "easybillz-backend"}


@app.get("/")
def root():
    return {"service": "EasyBillz API", "docs": "/docs", "health": "/health"}
