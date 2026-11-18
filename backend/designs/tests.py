import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from .models import Design

User = get_user_model()

LIST_URL = "/api/designs/"

def detail_url(design_id):
    return f"/api/designs/{design_id}/"

def version_url(design_id, version):
    return f"/api/designs/{design_id}/{version}/"

# ---------- fixtures ----------

@pytest.fixture
def owner():
    return User.objects.create_user(email="owner@example.com", password="pass12345")

@pytest.fixture
def other_user():
    return User.objects.create_user(email="other@example.com", password="pass12345")

@pytest.fixture
def owner_client(owner):
    client = APIClient()
    client.force_login(owner)
    return client

@pytest.fixture
def other_client(other_user):
    client = APIClient()
    client.force_login(other_user)
    return client

@pytest.fixture
def design(owner):
    return Design.objects.create(owner=owner, name="Kitchen")

# ---------- ownership ----------

@pytest.mark.django_db
def test_other_users_design_not_in_list(other_client, design):
    response = other_client.get(LIST_URL)
    assert response.status_code == 200

    ids = [d["id"] for d in response.json()["designs"]]
    assert design.id not in ids

@pytest.mark.django_db
def test_get_other_users_design_returns_404(other_client, design):
    response = other_client.get(detail_url(design.id))
    assert response.status_code == 404

@pytest.mark.django_db
def test_put_other_users_design_returns_409_and_does_not_change(other_client, design):
    response = other_client.put(
        version_url(design.id, design.version),
        {"name": "Hacked"},
        format="json",
    )
    assert response.status_code == 409

    design.refresh_from_db()
    assert design.name == "Kitchen"
    assert design.version == 1

@pytest.mark.django_db
def test_delete_other_users_design_returns_404_and_does_not_change(other_client, design):
    response = other_client.delete(detail_url(design.id))
    assert response.status_code == 404

    design.refresh_from_db()
    assert design.deleted_on is None

# ---------- versioning ----------

@pytest.mark.django_db
def test_put_with_old_version_returns_409(owner_client, design):
    response = owner_client.put(
            version_url(design.id, design.version - 1),
            {"name": "Hacked"},
            format="json",
        )
    assert response.status_code == 409
    
    design.refresh_from_db()
    assert design.name == "Kitchen"
    assert design.version == 1

@pytest.mark.django_db
def test_put_with_current_version_returns_version_plus_one(owner_client, design):
    response = owner_client.put(
                version_url(design.id, design.version),
                {"name": "Hacked"},
                format="json",
            )
    assert response.status_code == 200
    assert response.json()["version"] == design.version + 1

    design.refresh_from_db()
    assert design.name == "Hacked"

# ---------- description ----------

@pytest.mark.django_db
def test_new_design_has_empty_description(owner_client):
    response = owner_client.post(LIST_URL, {"name": "Hall closet"}, format="json")
    assert response.status_code == 200
    assert response.json()["description"] == ""

@pytest.mark.django_db
def test_put_saves_description(owner_client, design):
    response = owner_client.put(
                version_url(design.id, design.version),
                {"description": "Update bathroom closet for more storage"},
                format="json",
            )
    assert response.status_code == 200
    assert response.json()["description"] == "Update bathroom closet for more storage"

    design.refresh_from_db()
    assert design.description == "Update bathroom closet for more storage"

@pytest.mark.django_db
def test_put_description_over_256_chars_returns_400_and_does_not_change(owner_client, design):
    response = owner_client.put(
                version_url(design.id, design.version),
                {"description": "x" * 257},
                format="json",
            )
    assert response.status_code == 400

    design.refresh_from_db()
    assert design.description == ""
    assert design.version == 1

# ---------- delete ----------

@pytest.mark.django_db
def test_deleted_design_not_in_list(owner_client, design):
    response = owner_client.delete(detail_url(design.id))
    assert response.status_code == 204

    response = owner_client.get(LIST_URL)
    ids = [d["id"] for d in response.json()["designs"]]
    assert design.id not in ids
