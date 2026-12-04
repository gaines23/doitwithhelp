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

# ---------- space ----------

@pytest.mark.django_db
def test_new_design_defaults_to_closet(owner_client):
    response = owner_client.post(LIST_URL, {"name": "Hall closet"}, format="json")
    assert response.status_code == 200
    assert response.json()["space"] == "closet"

@pytest.mark.django_db
def test_create_with_space_saves_it(owner_client):
    response = owner_client.post(LIST_URL, {"name": "Garage wall", "space": "wall-shelving"}, format="json")
    assert response.status_code == 200
    assert response.json()["space"] == "wall-shelving"

@pytest.mark.django_db
def test_put_unknown_space_returns_400_and_does_not_change(owner_client, design):
    response = owner_client.put(
                version_url(design.id, design.version),
                {"space": "attic"},
                format="json",
            )
    assert response.status_code == 400

    design.refresh_from_db()
    assert design.space == "closet"
    assert design.version == 1

# ---------- snapshot ----------

@pytest.mark.django_db
def test_new_design_has_empty_snapshot(owner_client):
    response = owner_client.post(LIST_URL, {"name": "Hall closet"}, format="json")
    assert response.status_code == 200
    assert response.json()["snapshot"] == ""

@pytest.mark.django_db
def test_put_does_not_change_snapshot(owner_client, design):
    # Autosave sends the whole design, so an old copy must not clear a newer snapshot.
    design.snapshot = "https://example.com/snapshots/1.png"
    design.save()

    response = owner_client.put(
                version_url(design.id, design.version),
                {"name": "Renamed", "snapshot": ""},
                format="json",
            )
    assert response.status_code == 200
    assert response.json()["snapshot"] == "https://example.com/snapshots/1.png"

    design.refresh_from_db()
    assert design.name == "Renamed"
    assert design.snapshot == "https://example.com/snapshots/1.png"

# ---------- delete ----------

@pytest.mark.django_db
def test_deleted_design_not_in_list(owner_client, design):
    response = owner_client.delete(detail_url(design.id))
    assert response.status_code == 204

    response = owner_client.get(LIST_URL)
    ids = [d["id"] for d in response.json()["designs"]]
    assert design.id not in ids

# ---------- logged out ----------

@pytest.mark.django_db
@pytest.mark.parametrize("method", ["get", "post"])
def test_logged_out_list_returns_403(method):
    response = getattr(APIClient(), method)(LIST_URL, {"name": "Hall closet"}, format="json")
    assert response.status_code == 403
    assert Design.objects.count() == 0

@pytest.mark.django_db
def test_logged_out_get_returns_403(design):
    response = APIClient().get(detail_url(design.id))
    assert response.status_code == 403

@pytest.mark.django_db
def test_logged_out_put_returns_403_and_does_not_change(design):
    response = APIClient().put(
                version_url(design.id, design.version),
                {"name": "Hacked"},
                format="json",
            )
    assert response.status_code == 403

    design.refresh_from_db()
    assert design.name == "Kitchen"
    assert design.version == 1

@pytest.mark.django_db
def test_logged_out_delete_returns_403_and_does_not_change(design):
    response = APIClient().delete(detail_url(design.id))
    assert response.status_code == 403

    design.refresh_from_db()
    assert design.deleted_on is None

# ---------- CSRF ----------

@pytest.fixture
def csrf_client(owner):
    # APIClient skips CSRF checks unless asked; this one behaves like a browser with no token.
    client = APIClient(enforce_csrf_checks=True)
    client.force_login(owner)
    return client

@pytest.mark.django_db
def test_post_without_csrf_returns_403(csrf_client):
    response = csrf_client.post(LIST_URL, {"name": "Hall closet"}, format="json")
    assert response.status_code == 403
    assert Design.objects.count() == 0

@pytest.mark.django_db
def test_put_without_csrf_returns_403_and_does_not_change(csrf_client, design):
    response = csrf_client.put(
                version_url(design.id, design.version),
                {"name": "Hacked"},
                format="json",
            )
    assert response.status_code == 403

    design.refresh_from_db()
    assert design.name == "Kitchen"
    assert design.version == 1

@pytest.mark.django_db
def test_delete_without_csrf_returns_403_and_does_not_change(csrf_client, design):
    response = csrf_client.delete(detail_url(design.id))
    assert response.status_code == 403

    design.refresh_from_db()
    assert design.deleted_on is None

# ---------- read-only fields ----------

@pytest.mark.django_db
def test_create_ignores_owner_in_body(other_client, owner, other_user):
    response = other_client.post(LIST_URL, {"name": "Hall closet", "owner": owner.id}, format="json")
    assert response.status_code == 200

    created = Design.objects.get(id=response.json()["id"])
    assert created.owner == other_user

@pytest.mark.django_db
def test_create_ignores_id_in_body(other_client, design):
    response = other_client.post(LIST_URL, {"id": design.id, "name": "Overwrite"}, format="json")
    assert response.status_code == 200
    assert response.json()["id"] != design.id

    design.refresh_from_db()
    assert design.name == "Kitchen"

@pytest.mark.django_db
def test_put_ignores_owner_and_id_in_body(owner_client, owner, other_user, design):
    response = owner_client.put(
                version_url(design.id, design.version),
                {"owner": other_user.id, "id": design.id + 1000},
                format="json",
            )
    assert response.status_code == 200

    design.refresh_from_db()
    assert design.owner == owner
    assert Design.objects.filter(id=design.id).exists()

# ---------- unknown fields ----------

# A key that isn't a field would otherwise be dropped with no error, and autosave would
# show Saved for a value the server never stored.
@pytest.mark.django_db
def test_put_unknown_field_returns_400_and_does_not_change(owner_client, design):
    response = owner_client.put(
                version_url(design.id, design.version),
                {"name": "Renamed", "drawers": True},
                format="json",
            )
    assert response.status_code == 400
    assert response.json() == {"drawers": ["Unknown field."]}

    design.refresh_from_db()
    assert design.name == "Kitchen"
    assert design.version == 1

@pytest.mark.django_db
def test_create_with_unknown_field_returns_400(owner_client):
    response = owner_client.post(LIST_URL, {"name": "Hall closet", "drawers": True}, format="json")
    assert response.status_code == 400
    assert response.json() == {"drawers": ["Unknown field."]}
    assert Design.objects.count() == 0

@pytest.mark.django_db
def test_put_accepts_everything_get_returned(owner_client, design):
    # Autosave sends back the whole design from GET, read-only fields included.
    body = owner_client.get(detail_url(design.id)).json()
    response = owner_client.put(
                version_url(design.id, design.version),
                {**body, "name": "Renamed"},
                format="json",
            )
    assert response.status_code == 200

    design.refresh_from_db()
    assert design.name == "Renamed"

# ---------- wrong method for the URL ----------

@pytest.mark.django_db
def test_get_on_version_url_returns_405(owner_client, design):
    response = owner_client.get(version_url(design.id, design.version))
    assert response.status_code == 405

@pytest.mark.django_db
def test_delete_on_version_url_returns_405_and_does_not_change(owner_client, design):
    response = owner_client.delete(version_url(design.id, design.version))
    assert response.status_code == 405

    design.refresh_from_db()
    assert design.deleted_on is None

@pytest.mark.django_db
def test_put_on_detail_url_returns_405_and_does_not_change(owner_client, design):
    response = owner_client.put(detail_url(design.id), {"name": "Renamed"}, format="json")
    assert response.status_code == 405

    design.refresh_from_db()
    assert design.name == "Kitchen"
    assert design.version == 1
