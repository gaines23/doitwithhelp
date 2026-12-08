import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from .finish import validate_finish
from .models import Design


@pytest.mark.parametrize(
    "finish",
    [
        {},
        {"color": ""},
        {"color": "birch"},
        {"color": "white"},
        {"rod": ""},
        {"rod": "metal"},
        {"rod": "wood"},
        {"color": "white", "rod": "wood"},
    ],
)
def test_finish_that_is_allowed(finish):
    assert validate_finish(finish) == []


@pytest.mark.parametrize(
    ("finish", "paths"),
    [
        ("white", [""]),
        (None, [""]),
        (["white"], [""]),
        ({"color": "oak"}, ["color"]),
        ({"color": None}, ["color"]),
        ({"color": "birch", "sheen": "matte"}, ["sheen"]),
        ({"colour": "white"}, ["colour"]),
        ({"rod": "brass"}, ["rod"]),
        ({"rod": None}, ["rod"]),
        ({"rod": "birch"}, ["rod"]),  # a board colour is not a rod material
        ({"color": "wood"}, ["color"]),  # and a rod material is not a board colour
    ],
)
def test_finish_that_is_not_allowed(finish, paths):
    assert [path for path, _ in validate_finish(finish)] == paths


# ---------- serializer wiring ----------


def _design_and_client():
    owner = get_user_model().objects.create_user(email="owner@example.com", password="pass12345")
    design = Design.objects.create(owner=owner, name="Hall closet")
    client = APIClient()
    client.force_login(owner)
    return design, client


@pytest.mark.django_db
def test_put_with_bad_finish_returns_400_and_keeps_version():
    design, client = _design_and_client()

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"finish": {"color": "oak", "sheen": "matte"}},
        format="json",
    )
    assert response.status_code == 400
    assert response.json() == {
        "finish": {
            "color": "Must be one of birch, white, or empty.",
            "sheen": "Unknown field.",
        }
    }

    design.refresh_from_db()
    assert design.version == 1
    assert design.finish == {}


@pytest.mark.django_db
def test_put_with_finish_that_is_not_an_object_returns_400():
    design, client = _design_and_client()

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"finish": "white"},
        format="json",
    )
    assert response.status_code == 400
    assert response.json() == {"finish": ["Must be an object."]}


@pytest.mark.django_db
def test_put_saves_the_finish():
    design, client = _design_and_client()

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"finish": {"color": "white"}},
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["finish"] == {"color": "white"}

    design.refresh_from_db()
    assert design.finish == {"color": "white"}
    assert design.version == 2


@pytest.mark.django_db
def test_put_saves_the_rod_material_with_the_colour():
    design, client = _design_and_client()

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"finish": {"color": "white", "rod": "wood"}},
        format="json",
    )
    assert response.status_code == 200

    design.refresh_from_db()
    assert design.finish == {"color": "white", "rod": "wood"}


@pytest.mark.django_db
def test_put_with_a_bad_rod_material_returns_400():
    design, client = _design_and_client()

    response = client.put(
        f"/api/designs/{design.id}/{design.version}/",
        {"finish": {"rod": "brass"}},
        format="json",
    )
    assert response.status_code == 400
    assert response.json() == {"finish": {"rod": "Must be one of metal, wood, or empty."}}
