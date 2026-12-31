import logging
import os

import pytest
from django.core.files.storage import InMemoryStorage, storages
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


# ---------- logging ----------

def test_a_crash_is_logged_with_its_traceback(monkeypatch, caplog):
    def crash():
        raise RuntimeError("boom")

    monkeypatch.setattr("diwh.views.check_db", crash)
    response = APIClient(raise_request_exception=False).get("/api/health/")
    assert response.status_code == 500

    record = next(r for r in caplog.records if r.name == "django.request")
    assert record.levelname == "ERROR"
    assert record.exc_info[0] is RuntimeError


def test_logs_go_to_the_console_and_nowhere_else():
    # type() is, not isinstance: pytest adds handlers of its own that are subclasses.
    console = [h for h in logging.getLogger().handlers if type(h) is logging.StreamHandler]
    assert len(console) == 1
    # No handler of its own (Django's default would email ADMINS), so records go up to the root.
    django_logger = logging.getLogger("django")
    assert django_logger.handlers == []
    assert django_logger.propagate is True

# ---------- test safety (backend/conftest.py) ----------

def test_tests_use_the_fake_photo_reader_and_find_no_key(settings):
    assert settings.DIWH_AI_SERVICE == "fake"
    assert settings.ANTHROPIC_API_KEY == ""
    assert "ANTHROPIC_API_KEY" not in os.environ
    assert "ANTHROPIC_AUTH_TOKEN" not in os.environ


def test_tests_keep_uploaded_files_in_memory():
    assert isinstance(storages["default"], InMemoryStorage)