import pytest
from django.db import OperationalError
from rest_framework.test import APIClient


@pytest.mark.django_db
def test_health_ok():
    response = APIClient().get("/api/health/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "db": True}


def test_health_db_down(monkeypatch):
    def raise_operational_error():
        raise OperationalError("database is down")

    monkeypatch.setattr("diwh.views.check_db", raise_operational_error)
    response = APIClient().get("/api/health/")
    assert response.status_code == 503
    assert response.json() == {"status": "error", "db": False}
