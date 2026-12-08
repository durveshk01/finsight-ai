import os

from celery import Celery

from .api import _forecast_for, _persist_forecast
from .database import SessionLocal
from .models import Business

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
celery_app = Celery("finsight", broker=REDIS_URL, backend=REDIS_URL, include=["app.tasks"])
celery_app.conf.update(task_serializer="json", result_serializer="json", accept_content=["json"], task_track_started=True)


@celery_app.task(name="finsight.train_forecasts")
def train_forecasts(business_id: int, horizon: int = 30) -> dict:
    with SessionLocal() as db:
        business = db.get(Business, business_id)
        if not business:
            raise ValueError("Business workspace no longer exists")
        results = {}
        for kind, target in (("income", "revenue"), ("expense", "expenses")):
            result = _forecast_for(db, business, kind, horizon)
            _persist_forecast(db, business, target, result)
            results[target] = result
        db.commit()
        return {"revenue": results["revenue"], "expenses": results["expenses"]}
