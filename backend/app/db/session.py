from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from ..core.config import get_settings

settings = get_settings()
_url = settings.database_url
if _url.startswith("postgres://"):
    _url = "postgresql+psycopg://" + _url[len("postgres://"):]
elif _url.startswith("postgresql://"):
    _url = "postgresql+psycopg://" + _url[len("postgresql://"):]
connect_args = {"check_same_thread": False} if _url.startswith("sqlite") else {}
# Small pool for free-tier hosting (Render free + Supabase pooler): avoids
# exhausting Supabase connections from a single small instance, and recycles
# connections the pooler may have dropped while the service slept.
_pool_kwargs = {} if _url.startswith("sqlite") else {
    "pool_size": 5, "max_overflow": 5, "pool_recycle": 1800, "pool_timeout": 30,
}
engine = create_engine(_url, connect_args=connect_args, pool_pre_ping=True, **_pool_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
