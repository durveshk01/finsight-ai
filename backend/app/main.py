import logging
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from .api import router
from .database import SessionLocal, get_db, migrate_database
from .rate_limit import RateLimiter, RateLimitMiddleware
from .seed import seed_demo
from .security import is_production, validate_security_settings

logger = logging.getLogger("finsight.startup")
logger.setLevel(logging.INFO)
rate_limiter = RateLimiter(os.getenv("REDIS_URL"))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    validate_security_settings()
    if is_production() and not os.getenv("DATABASE_URL", "").strip():
        raise RuntimeError("Set DATABASE_URL explicitly in production; refusing the development SQLite fallback")
    logger.info("Applying database migrations")
    migrate_database()
    logger.info("Database migrations complete")
    if os.getenv("SEED_DEMO", "false" if is_production() else "true").lower() == "true":
        with SessionLocal() as db:
            seed_demo(db)
        logger.info("Demo data check complete")
    try:
        yield
    finally:
        await rate_limiter.close()


app = FastAPI(title="FinSight AI API", version="1.1.0", description="Financial analytics, forecasting, and cash flow planning API", lifespan=lifespan)
app.state.rate_limiter = rate_limiter
app.add_middleware(RateLimitMiddleware, limiter=rate_limiter)
origins = [origin.strip() for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",") if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                   allow_headers=["Authorization", "Content-Type", "X-Business-Id"], expose_headers=["Content-Disposition", "Retry-After"])
app.include_router(router)


@app.exception_handler(RequestValidationError)
async def validation_error(_request, exc):
    return JSONResponse(status_code=422, content={"detail": [
        {"loc": error["loc"], "msg": error["msg"], "type": error["type"]} for error in exc.errors()]})


@app.get("/api/health")
@app.get("/health")
def health(db: Session = Depends(get_db)) -> dict:
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(status_code=503, detail="Database unavailable") from None
    return {"status": "ok", "service": "finsight-api"}
