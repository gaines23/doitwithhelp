import json
import os
from pathlib import Path

import pytest

from .doors import validate_doors

# The same cases run in frontend engine/schema.test.js, so both sides agree on the shape.
# In Docker the frontend fixtures folder is mounted read-only (see docker-compose.yml).
FIXTURES_DIR = Path(
    os.environ.get(
        "ENGINE_FIXTURES_DIR",
        Path(__file__).resolve().parents[2] / "frontend" / "src" / "engine" / "fixtures",
    )
)

CASES = json.loads((FIXTURES_DIR / "doors.json").read_text())["cases"]


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_doors_fixture(case):
    paths = sorted(path for path, _ in validate_doors(case["doors"]))
    assert paths == sorted(case["errors"])


# ---------- serializer wiring ----------


def _design_and_client():
    from django.contrib.auth import get_user_model
    from rest_framework.test import APIClient

    from .models import Design

    owner = get_user_model().objects.create_user(email="owner@example.com", password="pass12345")
    design = Design.objects.create(owner=owner, name="Hall closet")
    client = APIClient()
    client.force_login(owner)
    return design, client


@pytest.mark.django_db
def test_put_with_bad_doors_returns_400_and_keeps_version():
    design, client = _design_and_client()

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"doors": {"current": "slidng", "now": "sliding"}},
        format="json",
    )
    assert response.status_code == 400
    assert response.json() == {
        "doors": {
            "current": "Must be one of none, sliding, bifold, hinged, pocket, accordion, or empty.",
            "now": "Unknown field.",
        }
    }

    design.refresh_from_db()
    assert design.version == 1
    assert design.doors == {}


@pytest.mark.django_db
def test_put_with_doors_that_are_not_an_object_returns_400():
    design, client = _design_and_client()

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"doors": "sliding"},
        format="json",
    )
    assert response.status_code == 400
    assert response.json() == {"doors": ["Must be an object."]}


@pytest.mark.django_db
def test_put_saves_current_doors_and_no_change_planned():
    design, client = _design_and_client()
    doors = {"current": "sliding", "planned": ""}

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"doors": doors},
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["doors"] == doors

    design.refresh_from_db()
    assert design.doors == doors
    assert design.version == 2
