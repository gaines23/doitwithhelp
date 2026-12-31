import threading

import pytest
from django.contrib.auth import get_user_model
from django.db import connections
from rest_framework.test import APIClient

from .models import BuildProgress, Design, DesignSnapshot

User = get_user_model()

LIST_URL = "/api/designs/"

def detail_url(design_id):
    return f"/api/designs/{design_id}/"

def version_url(design_id, version):
    return f"/api/designs/{design_id}/{version}/"

def snapshots_url(design_id):
    return f"/api/designs/{design_id}/snapshots/"

def progress_url(design_id):
    return f"/api/designs/{design_id}/progress/"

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

# ---------- sizes sent with the create (the New design page) ----------

@pytest.mark.django_db
def test_create_with_zone_saves_it(owner_client):
    zone = {"width": {"value": 2304, "source": "entered"}, "depth": {"value": 768, "source": "entered"}}
    response = owner_client.post(LIST_URL, {"name": "Hall closet", "zone": zone}, format="json")
    assert response.status_code == 200
    assert response.json()["zone"] == zone
    assert Design.objects.get(id=response.json()["id"]).zone == zone

# A size can't be called measured without its tape readings, at creation too.
@pytest.mark.django_db
def test_create_with_bad_zone_returns_400_and_creates_nothing(owner_client):
    zone = {"width": {"value": 2304, "source": "measured"}}
    response = owner_client.post(LIST_URL, {"name": "Hall closet", "zone": zone}, format="json")
    assert response.status_code == 400
    assert Design.objects.count() == 0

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

# ---------- card image ----------

@pytest.mark.django_db
def test_new_design_has_empty_card_image(owner_client):
    response = owner_client.post(LIST_URL, {"name": "Hall closet"}, format="json")
    assert response.status_code == 200
    assert response.json()["card_image"] == ""

@pytest.mark.django_db
def test_put_does_not_change_card_image(owner_client, design):
    # Autosave sends the whole design, so an old copy must not clear a newer picture.
    design.card_image = "https://example.com/cards/1.png"
    design.save()

    response = owner_client.put(
                version_url(design.id, design.version),
                {"name": "Renamed", "card_image": ""},
                format="json",
            )
    assert response.status_code == 200
    assert response.json()["card_image"] == "https://example.com/cards/1.png"

    design.refresh_from_db()
    assert design.name == "Renamed"
    assert design.card_image == "https://example.com/cards/1.png"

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

# ---------- snapshots ----------

# What the editor sends when Save a copy is pressed: the four things undo covers.
def snapshot_body(**changes):
    inches = lambda n: {"value": n * 32, "source": "entered"}
    body = {
        "zone": {"width": inches(72), "height": inches(96), "depth": inches(24)},
        "doors": {"current": "sliding"},
        "finish": {"color": "white"},
        "parts": [{"id": "panel-1", "type": "panel", "x": 960, "h": 2664, "z": 0, "d": 448}],
    }
    return {**body, **changes}

@pytest.mark.django_db
def test_save_snapshot_stores_the_copy_and_returns_it(owner_client, design):
    body = snapshot_body()
    response = owner_client.post(snapshots_url(design.id), body, format="json")
    assert response.status_code == 201

    saved = response.json()
    assert saved["design"] == design.id
    assert {key: saved[key] for key in body} == body
    assert saved["created_on"]

    snapshot = DesignSnapshot.objects.get(id=saved["id"])
    assert snapshot.design == design
    assert snapshot.parts == body["parts"]

@pytest.mark.django_db
def test_save_snapshot_does_not_change_the_design(owner_client, design):
    response = owner_client.post(snapshots_url(design.id), snapshot_body(), format="json")
    assert response.status_code == 201

    design.refresh_from_db()
    assert design.version == 1
    assert design.parts == []
    assert design.zone == {}

@pytest.mark.django_db
def test_snapshots_are_listed_newest_first(owner_client, design):
    first = owner_client.post(snapshots_url(design.id), snapshot_body(), format="json").json()
    second = owner_client.post(snapshots_url(design.id), snapshot_body(finish={}), format="json").json()

    response = owner_client.get(snapshots_url(design.id))
    assert response.status_code == 200
    assert [s["id"] for s in response.json()["snapshots"]] == [second["id"], first["id"]]

@pytest.mark.django_db
def test_snapshot_list_has_only_this_designs_snapshots(owner_client, owner, design):
    other_design = Design.objects.create(owner=owner, name="Bedroom")
    DesignSnapshot.objects.create(design=other_design)
    mine = DesignSnapshot.objects.create(design=design)

    response = owner_client.get(snapshots_url(design.id))
    assert [s["id"] for s in response.json()["snapshots"]] == [mine.id]

@pytest.mark.django_db
def test_deleted_snapshot_not_in_list(owner_client, design):
    DesignSnapshot.objects.create(design=design, deleted_on=design.created_on)

    response = owner_client.get(snapshots_url(design.id))
    assert response.json()["snapshots"] == []

@pytest.mark.django_db
@pytest.mark.parametrize("method", ["get", "post"])
def test_other_users_design_snapshots_return_404(other_client, design, method):
    DesignSnapshot.objects.create(design=design)

    response = getattr(other_client, method)(snapshots_url(design.id), snapshot_body(), format="json")
    assert response.status_code == 404
    assert design.snapshots.count() == 1

@pytest.mark.django_db
@pytest.mark.parametrize("method", ["get", "post"])
def test_deleted_designs_snapshots_return_404(owner_client, design, method):
    owner_client.delete(detail_url(design.id))

    response = getattr(owner_client, method)(snapshots_url(design.id), snapshot_body(), format="json")
    assert response.status_code == 404
    assert design.snapshots.count() == 0

@pytest.mark.django_db
@pytest.mark.parametrize("method", ["get", "post"])
def test_logged_out_snapshots_return_403(design, method):
    response = getattr(APIClient(), method)(snapshots_url(design.id), snapshot_body(), format="json")
    assert response.status_code == 403
    assert design.snapshots.count() == 0

@pytest.mark.django_db
@pytest.mark.parametrize("missing", ["zone", "doors", "finish", "parts"])
def test_save_snapshot_needs_all_four_parts_of_the_design(owner_client, design, missing):
    # Restoring a snapshot saved without one of them would wipe that part of the design.
    body = snapshot_body()
    del body[missing]

    response = owner_client.post(snapshots_url(design.id), body, format="json")
    assert response.status_code == 400
    assert response.json() == {missing: ["This field is required."]}
    assert design.snapshots.count() == 0

@pytest.mark.django_db
def test_save_snapshot_with_unknown_field_returns_400(owner_client, design):
    response = owner_client.post(snapshots_url(design.id), snapshot_body(name="Copy"), format="json")
    assert response.status_code == 400
    assert response.json() == {"name": ["Unknown field."]}
    assert design.snapshots.count() == 0

@pytest.mark.django_db
@pytest.mark.parametrize(
    ("field", "value"),
    [("zone", {"width": 5}), ("doors", {"current": "slidng"}), ("finish", {"color": "oak"})],
)
def test_save_snapshot_is_checked_like_a_design(owner_client, design, field, value):
    response = owner_client.post(snapshots_url(design.id), snapshot_body(**{field: value}), format="json")
    assert response.status_code == 400
    assert list(response.json()) == [field]
    assert design.snapshots.count() == 0

@pytest.mark.django_db
def test_save_snapshot_ignores_design_and_id_in_body(owner_client, owner, design):
    other_design = Design.objects.create(owner=owner, name="Bedroom")

    body = snapshot_body(id=9999, design=other_design.id)
    response = owner_client.post(snapshots_url(design.id), body, format="json")
    assert response.status_code == 201
    assert response.json()["design"] == design.id
    assert response.json()["id"] != 9999
    assert other_design.snapshots.count() == 0

# ---------- build progress: the boxes ticked on the instructions ----------

LEVEL = "shelf-1@0,960,1128,1152,0,448|Check that it is level."
FLAT = "shelf-1@0,960,1128,1152,0,448|Set it flat."
HANG = "rod-1@0,960,2560,2592,336,368|Hang it."

@pytest.mark.django_db
def test_progress_of_a_design_nothing_was_ticked_on_is_empty(owner_client, design):
    response = owner_client.get(progress_url(design.id))
    assert response.status_code == 200
    assert response.json() == {"ticks": []}
    # Looking stores nothing.
    assert BuildProgress.objects.count() == 0

@pytest.mark.django_db
def test_put_add_ticks_a_box_and_get_returns_it(owner_client, owner, design):
    response = owner_client.put(progress_url(design.id), {"add": [LEVEL]}, format="json")
    assert response.status_code == 200
    assert response.json() == {"ticks": [LEVEL]}

    assert owner_client.get(progress_url(design.id)).json() == {"ticks": [LEVEL]}
    progress = BuildProgress.objects.get()
    assert (progress.design_id, progress.user_id, progress.ticks) == (design.id, owner.id, [LEVEL])

@pytest.mark.django_db
def test_put_add_and_remove_change_only_the_keys_they_name(owner_client, design):
    owner_client.put(progress_url(design.id), {"add": [LEVEL, FLAT]}, format="json")
    response = owner_client.put(progress_url(design.id), {"add": [HANG], "remove": [LEVEL]}, format="json")
    assert response.json() == {"ticks": [FLAT, HANG]}
    # Removing a key that is not ticked, and adding one that is, change nothing.
    response = owner_client.put(progress_url(design.id), {"add": [FLAT], "remove": [LEVEL]}, format="json")
    assert response.json() == {"ticks": [FLAT, HANG]}
    assert BuildProgress.objects.count() == 1

@pytest.mark.django_db
def test_put_add_keeps_what_another_device_ticked_since(owner, design):
    # Two devices of one user, each with its own session, neither sending what the other ticked.
    phone, laptop = APIClient(), APIClient()
    phone.force_login(owner)
    laptop.force_login(owner)
    phone.put(progress_url(design.id), {"add": [LEVEL]}, format="json")
    response = laptop.put(progress_url(design.id), {"add": [HANG]}, format="json")
    assert response.json() == {"ticks": [LEVEL, HANG]}
    assert phone.get(progress_url(design.id)).json() == {"ticks": [LEVEL, HANG]}

@pytest.mark.django_db
def test_put_ticks_replaces_the_whole_list_and_an_empty_one_unticks_everything(owner_client, design):
    owner_client.put(progress_url(design.id), {"add": [LEVEL, FLAT]}, format="json")
    response = owner_client.put(progress_url(design.id), {"ticks": [HANG, HANG, LEVEL]}, format="json")
    # Each key once, in the order sent.
    assert response.json() == {"ticks": [HANG, LEVEL]}
    response = owner_client.put(progress_url(design.id), {"ticks": []}, format="json")
    assert response.status_code == 200
    assert response.json() == {"ticks": []}
    # The row stays: nothing of a user's is hard-deleted.
    assert BuildProgress.objects.get().ticks == []

@pytest.mark.django_db
def test_put_keeps_a_key_exactly_as_sent(owner_client, design):
    odd = " shelf-1|Set it flat, with its top 36 in from the floor.  "
    response = owner_client.put(progress_url(design.id), {"add": [odd]}, format="json")
    assert response.json() == {"ticks": [odd]}

@pytest.mark.django_db
def test_progress_does_not_change_the_design_or_its_version(owner_client, design):
    before = (design.version, design.updated_on, design.step)
    owner_client.put(progress_url(design.id), {"add": [LEVEL]}, format="json")
    design.refresh_from_db()
    assert (design.version, design.updated_on, design.step) == before
    assert "progress" not in owner_client.get(detail_url(design.id)).json()

@pytest.mark.django_db
def test_progress_is_kept_for_each_design(owner_client, owner, design):
    second = Design.objects.create(owner=owner, name="Hall")
    owner_client.put(progress_url(design.id), {"add": [LEVEL]}, format="json")
    owner_client.put(progress_url(second.id), {"add": [HANG]}, format="json")
    assert owner_client.get(progress_url(design.id)).json() == {"ticks": [LEVEL]}
    assert owner_client.get(progress_url(second.id)).json() == {"ticks": [HANG]}

@pytest.mark.django_db
def test_progress_is_kept_for_each_user(owner_client, owner, other_user, design):
    # Another user's ticks on the same design, as there would be if designs were shared.
    BuildProgress.objects.create(design=design, user=other_user, ticks=[HANG])
    assert owner_client.get(progress_url(design.id)).json() == {"ticks": []}
    owner_client.put(progress_url(design.id), {"add": [LEVEL]}, format="json")
    assert BuildProgress.objects.get(user=owner).ticks == [LEVEL]
    assert BuildProgress.objects.get(user=other_user).ticks == [HANG]

@pytest.mark.django_db
@pytest.mark.parametrize("method", ["get", "put"])
def test_other_users_design_progress_returns_404_and_stores_nothing(other_client, design, method):
    response = getattr(other_client, method)(progress_url(design.id), {"add": [LEVEL]}, format="json")
    assert response.status_code == 404
    assert BuildProgress.objects.count() == 0

@pytest.mark.django_db
@pytest.mark.parametrize("method", ["get", "put"])
def test_deleted_designs_progress_returns_404(owner_client, design, method):
    owner_client.put(progress_url(design.id), {"add": [LEVEL]}, format="json")
    owner_client.delete(detail_url(design.id))
    response = getattr(owner_client, method)(progress_url(design.id), {"add": [HANG]}, format="json")
    assert response.status_code == 404
    # What was ticked is still stored with the deleted design.
    assert BuildProgress.objects.get().ticks == [LEVEL]

@pytest.mark.django_db
@pytest.mark.parametrize("method", ["get", "put"])
def test_logged_out_progress_returns_403_and_stores_nothing(design, method):
    response = getattr(APIClient(), method)(progress_url(design.id), {"add": [LEVEL]}, format="json")
    assert response.status_code == 403
    assert BuildProgress.objects.count() == 0

@pytest.mark.django_db
def test_put_progress_without_csrf_returns_403_and_stores_nothing(csrf_client, design):
    response = csrf_client.put(progress_url(design.id), {"add": [LEVEL]}, format="json")
    assert response.status_code == 403
    assert BuildProgress.objects.count() == 0

@pytest.mark.django_db
@pytest.mark.parametrize("body", [
    {},
    {"ticks": [LEVEL], "add": [HANG]},
    {"ticks": [LEVEL], "remove": [HANG]},
    {"ticks": "all"},
    {"add": LEVEL},
    {"add": [""]},
    {"add": [None]},
    {"add": [["nested"]]},
    {"add": [{"key": LEVEL}]},
    {"add": ["x" * 1001]},
    {"remove": ["x" * 1001]},
    {"ticks": ["x" * 1001]},
    {"add": [LEVEL], "user": 2},
    {"add": [LEVEL], "design": 2},
    {"ticked": [LEVEL]},
])
def test_put_progress_that_is_not_a_change_returns_400_and_does_not_change(owner_client, design, body):
    owner_client.put(progress_url(design.id), {"add": [FLAT]}, format="json")
    response = owner_client.put(progress_url(design.id), body, format="json")
    assert response.status_code == 400
    assert BuildProgress.objects.get().ticks == [FLAT]

@pytest.mark.django_db
def test_put_progress_takes_a_key_of_1000_characters(owner_client, design):
    key = "x" * 1000
    assert owner_client.put(progress_url(design.id), {"add": [key]}, format="json").json() == {"ticks": [key]}

@pytest.mark.django_db
def test_put_progress_over_the_most_ticks_returns_400_and_does_not_change(owner_client, owner, design):
    full = [f"key-{n}" for n in range(5000)]
    BuildProgress.objects.create(design=design, user=owner, ticks=full)
    response = owner_client.put(progress_url(design.id), {"add": ["one more"]}, format="json")
    assert response.status_code == 400
    assert BuildProgress.objects.get().ticks == full
    # A key that is there already is no new tick, and a swap keeps the count.
    assert owner_client.put(progress_url(design.id), {"add": ["key-7"]}, format="json").status_code == 200
    assert owner_client.put(progress_url(design.id), {"add": ["one more"], "remove": ["key-0"]}, format="json").status_code == 200
    assert owner_client.put(progress_url(design.id), {"ticks": full + ["one more"]}, format="json").status_code == 400

@pytest.mark.django_db
@pytest.mark.parametrize("method", ["post", "delete", "patch"])
def test_progress_takes_get_and_put_only(owner_client, design, method):
    owner_client.put(progress_url(design.id), {"add": [LEVEL]}, format="json")
    response = getattr(owner_client, method)(progress_url(design.id), {"add": [HANG]}, format="json")
    assert response.status_code == 405
    assert BuildProgress.objects.get().ticks == [LEVEL]

@pytest.mark.django_db
def test_deleting_a_user_or_a_design_row_takes_its_progress(owner, other_user, design):
    BuildProgress.objects.create(design=design, user=owner, ticks=[LEVEL])
    BuildProgress.objects.create(design=design, user=other_user, ticks=[HANG])
    # The row of a user goes with that user, and no other row does.
    other_user.delete()
    assert [progress.user_id for progress in BuildProgress.objects.all()] == [owner.id]
    assert Design.objects.filter(id=design.id).exists()
    design.delete()
    assert BuildProgress.objects.count() == 0

# Real threads and real transactions: the row lock is what this is about, and a test that
# runs inside one transaction cannot see it.
@pytest.mark.django_db(transaction=True)
def test_ticks_sent_at_the_same_moment_are_all_kept(owner):
    for round_n in range(4):
        # A design with no progress yet, so the first tick of each device also races to make the row.
        design = Design.objects.create(owner=owner, name=f"Round {round_n}")
        start = threading.Barrier(6)
        statuses = []

        def tick(n, design=design, start=start, statuses=statuses):
            try:
                client = APIClient()
                client.force_login(owner)
                start.wait()
                statuses.append(client.put(progress_url(design.id), {"add": [f"key-{n}"]}, format="json").status_code)
            finally:
                connections.close_all()

        threads = [threading.Thread(target=tick, args=(n,)) for n in range(6)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        assert statuses == [200] * 6
        assert sorted(BuildProgress.objects.get(design=design).ticks) == [f"key-{n}" for n in range(6)]

