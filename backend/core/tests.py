"""API tests — the smoke scripts, promoted to a real suite.

Run: .venv/bin/pytest (pytest-django creates a throwaway test DB).
"""

import pytest
from django.contrib.auth.models import User
from rest_framework.test import APIClient

from core.models import Milestone, Note


@pytest.fixture
def user(db):
    return User.objects.create_user("tester")


@pytest.fixture
def client(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


def test_capture_and_tombstone_delete(client, user):
    r = client.post("/api/notes/", {"body": "hello"}, format="json")
    assert r.status_code == 201
    nid = r.data["id"]

    r = client.delete(f"/api/notes/{nid}/")
    assert r.status_code == 204
    assert client.get("/api/notes/").data["count"] == 0  # hidden from API…
    ghost = Note.all_objects.get(id=nid)
    assert ghost.deleted_at is not None  # …but the row survives


def test_cross_user_isolation(client, user):
    client.post("/api/notes/", {"body": "mine"}, format="json")
    other = APIClient()
    other.force_authenticate(User.objects.create_user("intruder"))
    assert other.get("/api/notes/").data["count"] == 0


def test_cross_tenant_references_rejected(client, user):
    """You cannot attach your note to another user's item by guessing ids."""
    victim = User.objects.create_user("victim")
    other = APIClient()
    other.force_authenticate(victim)
    iid = other.post("/api/interests/", {"name": "theirs"}, format="json").data["id"]
    item = other.post("/api/items/", {"interest": iid, "title": "their item"}, format="json")

    r = client.post("/api/notes/", {"body": "x", "item": item.data["id"]}, format="json")
    assert r.status_code == 400


def test_tags_by_name(client, user):
    r = client.post("/api/notes/", {"body": "x", "tags": ["Rust", "sync"]}, format="json")
    assert r.status_code == 201
    assert sorted(t["name"] for t in r.data["tags"]) == ["rust", "sync"]
    # same name reuses the tag, case-insensitively lowered
    r2 = client.post("/api/notes/", {"body": "y", "tags": ["rust"]}, format="json")
    assert client.get("/api/tags/").data["count"] == 2
    assert r2.data["tags"][0]["name"] == "rust"


def _mk_journey_tree(client):
    j = client.post("/api/journeys/", {"title": "J"}, format="json").data["id"]
    month = client.post("/api/milestones/", {"journey": j, "title": "month"}, format="json").data[
        "id"
    ]
    day = client.post(
        "/api/milestones/", {"journey": j, "title": "day", "parent": month}, format="json"
    ).data["id"]
    t1 = client.post(
        "/api/milestones/", {"journey": j, "title": "t1", "parent": day}, format="json"
    ).data["id"]
    t2 = client.post(
        "/api/milestones/", {"journey": j, "title": "t2", "parent": day}, format="json"
    ).data["id"]
    return j, month, day, t1, t2


def test_derived_done_propagates_up_and_down(client, user):
    j, month, day, t1, t2 = _mk_journey_tree(client)

    client.patch(f"/api/milestones/{t1}/", {"done": True}, format="json")
    client.patch(f"/api/milestones/{t2}/", {"done": True}, format="json")
    assert Milestone.objects.get(id=day).done  # day derived
    assert Milestone.objects.get(id=month).done  # cascaded to month

    client.patch(f"/api/milestones/{t1}/", {"done": False}, format="json")
    assert not Milestone.objects.get(id=day).done  # reopened
    assert not Milestone.objects.get(id=month).done


def test_parent_with_children_rejects_direct_toggle(client, user):
    _, month, *_ = _mk_journey_tree(client)
    r = client.patch(f"/api/milestones/{month}/", {"done": True}, format="json")
    assert r.status_code == 400


def test_rebaseline_recorded_and_unforgeable(client, user):
    j, _, day, *_ = _mk_journey_tree(client)
    client.patch(f"/api/milestones/{day}/", {"target_date": "2026-09-01"}, format="json")
    r = client.patch(f"/api/milestones/{day}/", {"target_date": "2026-09-15"}, format="json")
    assert r.data["rebaseline_history"][0]["from"] == "2026-09-01"

    r = client.patch(f"/api/milestones/{day}/", {"rebaseline_history": []}, format="json")
    assert r.data["rebaseline_history"] != []  # read-only, server-maintained


def test_docket_leaves_only(client, user):
    j, month, day, t1, _ = _mk_journey_tree(client)
    client.patch(f"/api/milestones/{day}/", {"target_date": "2026-08-05"}, format="json")
    client.patch(f"/api/milestones/{t1}/", {"target_date": "2026-08-05"}, format="json")

    r = client.get("/api/milestones/?due=2026-08-05&leaves=1")
    titles = [m["title"] for m in r.data["results"]]
    assert "t1" in titles and "day" not in titles  # containers excluded


def test_journey_export_markdown(client, user):
    j, *_ = _mk_journey_tree(client)
    r = client.get(f"/api/journeys/{j}/export/")
    body = r.content.decode()
    assert r["Content-Type"].startswith("text/markdown")
    assert "# J" in body and "- [ ] month" in body


def test_export_all_includes_tombstones(client, user):
    nid = client.post("/api/notes/", {"body": "doomed"}, format="json").data["id"]
    client.delete(f"/api/notes/{nid}/")
    r = client.get("/api/export/")
    exported = [n for n in r.data["notes"] if n["id"] == nid]
    assert exported and exported[0]["deleted_at"] is not None


def test_search_fts(client, user):
    client.post("/api/notes/", {"body": "pgvector does semantic search"}, format="json")
    r = client.get("/api/search/?q=pgvector")
    assert len(r.data["notes"]) == 1


def test_note_attaches_directly_to_interest(client, user):
    iid = client.post("/api/interests/", {"name": "rust"}, format="json").data["id"]
    client.post("/api/notes/", {"body": "borrowck musings", "interest": iid}, format="json")
    r = client.get(f"/api/notes/?interest={iid}")
    assert r.data["count"] == 1
    assert client.get("/api/interests/").data["results"][0]["notes_count"] == 1


def test_tombstoned_item_notes_leave_interest_stream(client, user):
    iid = client.post("/api/interests/", {"name": "go"}, format="json").data["id"]
    item = client.post("/api/items/", {"interest": iid, "title": "glomers"}, format="json").data[
        "id"
    ]
    client.post("/api/notes/", {"body": "echo done", "item": item}, format="json")
    assert client.get(f"/api/notes/?interest={iid}").data["count"] == 1
    client.delete(f"/api/items/{item}/")
    assert client.get(f"/api/notes/?interest={iid}").data["count"] == 0


def test_item_tags_by_name(client, user):
    iid = client.post("/api/interests/", {"name": "sd"}, format="json").data["id"]
    r = client.post(
        "/api/items/", {"interest": iid, "title": "DDIA", "tags": ["Book", "core"]}, format="json"
    )
    assert r.status_code == 201
    assert sorted(t["name"] for t in r.data["tags"]) == ["book", "core"]


def test_blank_body_note_for_editor_flow(client, user):
    r = client.post("/api/notes/", {"body": ""}, format="json")
    assert r.status_code == 201
