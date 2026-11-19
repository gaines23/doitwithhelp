import json
import os
from pathlib import Path

import pytest

from .zone import validate_zone

# The same cases run in frontend engine/schema.test.js, so both sides agree on the shape.
# In Docker the frontend fixtures folder is mounted read-only (see docker-compose.yml).
FIXTURES_DIR = Path(
    os.environ.get(
        "ENGINE_FIXTURES_DIR",
        Path(__file__).resolve().parents[2] / "frontend" / "src" / "engine" / "fixtures",
    )
)

CASES = json.loads((FIXTURES_DIR / "zone.json").read_text())["cases"]


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_zone_fixture(case):
    paths = sorted(path for path, _ in validate_zone(case["zone"]))
    assert paths == sorted(case["errors"])


# ---------- serializer wiring ----------

@pytest.mark.django_db
def test_put_with_bad_zone_returns_400_and_keeps_version():
    from django.contrib.auth import get_user_model
    from rest_framework.test import APIClient

    from .models import Design

    owner = get_user_model().objects.create_user(email="owner@example.com", password="pass12345")
    design = Design.objects.create(owner=owner, name="Kitchen")
    client = APIClient()
    client.force_login(owner)

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"zone": {"width": 2304}},
        format="json",
    )
    assert response.status_code == 400
    assert response.json() == {"zone": {"width": "Must be an object with value and source."}}

    design.refresh_from_db()
    assert design.version == 1
    assert design.zone == {}
