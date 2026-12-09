import json
import os
from pathlib import Path

import pytest

from .tool_profile import validate_tool_profile

# The same cases run in frontend engine/tools/tools.test.js, so both sides agree on the shape.
# In Docker the frontend fixtures folder is mounted read-only (see docker-compose.yml).
FIXTURES_DIR = Path(
    os.environ.get(
        "ENGINE_FIXTURES_DIR",
        Path(__file__).resolve().parents[2] / "frontend" / "src" / "engine" / "fixtures",
    )
)

CASES = json.loads((FIXTURES_DIR / "tool_profile.json").read_text())["cases"]


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_tool_profile_fixture(case):
    paths = sorted(path for path, _ in validate_tool_profile(case["profile"]))
    assert paths == sorted(case["errors"])


def test_fixture_has_passing_and_failing_cases():
    assert any(case["errors"] == [] for case in CASES)
    assert any(case["errors"] for case in CASES)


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
def test_put_with_bad_tool_profile_returns_400_and_keeps_version():
    design, client = _design_and_client()

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"tool_profile": {"tools": ["drill", "jigsaw", "drill"], "cutting": "shop", "level": 2}},
        format="json",
    )
    assert response.status_code == 400
    assert response.json() == {
        "tool_profile": {
            "level": "Unknown field.",
            "tools.1": (
                "Must be one of drill, level, stud_finder, circular_saw, saw_guide, "
                "pocket_hole_jig, table_saw, router."
            ),
            "tools.2": "Listed more than once.",
            "cutting": "Must be one of self, store, unknown.",
        }
    }

    design.refresh_from_db()
    assert design.version == 1
    assert design.tool_profile == {}


@pytest.mark.django_db
def test_put_with_tool_profile_that_is_not_an_object_returns_400():
    design, client = _design_and_client()

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"tool_profile": "unknown"},
        format="json",
    )
    assert response.status_code == 400
    assert response.json() == {"tool_profile": ["Must be an object."]}


@pytest.mark.django_db
def test_put_saves_tool_answers():
    design, client = _design_and_client()
    tool_profile = {"tools": ["drill", "pocket_hole_jig"], "cutting": "unknown", "experience": "kits"}

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"tool_profile": tool_profile},
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["tool_profile"] == tool_profile

    design.refresh_from_db()
    assert design.tool_profile == tool_profile
    assert design.version == 2
