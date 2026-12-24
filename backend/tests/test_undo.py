import pytest

from tests.test_tasks import add, get, inbox_id, titles


def undo(client, change_set_id, force=False):
    return client.post(f"/api/activity/{change_set_id}/undo", json={"force": force})


def patch(client, task_id, **fields):
    return client.patch(f"/api/tasks/{task_id}", json=fields).json()["change_set_id"]


def test_undo_create(client):
    written = add(client, "Milk")
    assert undo(client, written["change_set_id"]).status_code == 204
    assert titles(client, view="all") == []
    assert client.get("/api/activity").json()[0]["undone_at"] is not None


def test_undo_edit_restores_types(client):
    task_id = add(client, "Milk", due_date="2026-01-05", due_time="10:00")["id"]
    change = patch(client, task_id, title="Bread", due_date=None, priority="high")
    assert undo(client, change).status_code == 204
    task = get(client, task_id)
    assert (task["title"], task["priority"]) == ("Milk", "none")
    assert (task["due_date"], task["due_time"]) == ("2026-01-05", "10:00:00")


def test_undo_completion_with_subtasks(client):
    parent = add(client, "Essay")["id"]
    child = add(client, "Outline", parent_id=parent)["id"]
    change = patch(client, parent, status="done", complete_subtasks=True)
    undo(client, change)
    assert [get(client, i)["status"] for i in (parent, child)] == ["todo", "todo"]
    assert get(client, child)["completed_at"] is None


def test_one_undo_restores_a_deleted_task_and_its_subtasks(client):
    parent = add(client, "Essay")["id"]
    child = add(client, "Outline", parent_id=parent)["id"]
    change = client.delete(f"/api/tasks/{parent}").json()["change_set_id"]
    undo(client, change)
    assert get(client, child)["parent_id"] == parent


def test_undo_rename_and_create_list(client):
    made = client.post("/api/lists", json={"name": "College"}).json()
    renamed = client.patch(f"/api/lists/{made['id']}", json={"name": "Uni"}).json()
    undo(client, renamed["change_set_id"])
    assert client.get("/api/lists").json()[1]["name"] == "College"
    assert undo(client, made["change_set_id"]).status_code == 204
    assert len(client.get("/api/lists").json()) == 1


@pytest.mark.parametrize("choice", ["move", "delete"])
def test_undo_delete_list(client, choice):
    college = client.post("/api/lists", json={"name": "College"}).json()["id"]
    task_id = add(client, "Essay", list_id=college)["id"]
    deleted = client.delete(f"/api/lists/{college}", params={"tasks": choice}).json()
    assert undo(client, deleted["change_set_id"]).status_code == 204
    assert get(client, task_id)["list_id"] == college


def test_newer_change_needs_confirmation(client):
    task_id = add(client, "Milk")["id"]
    first = patch(client, task_id, title="Bread")
    patch(client, task_id, title="Eggs")

    response = undo(client, first)
    assert (response.status_code, response.json()["code"]) == (409, "changed_since")
    assert response.json()["items"] == ["Eggs"]
    assert get(client, task_id)["title"] == "Eggs"

    assert undo(client, first, force=True).status_code == 204
    assert get(client, task_id)["title"] == "Milk"


def test_later_change_to_another_field_is_kept(client):
    task_id = add(client, "Milk")["id"]
    first = patch(client, task_id, title="Bread")
    patch(client, task_id, priority="high")
    assert undo(client, first).status_code == 204
    assert (get(client, task_id)["title"], get(client, task_id)["priority"]) == ("Milk", "high")


def test_undo_cannot_run_twice(client):
    change = add(client)["change_set_id"]
    undo(client, change)
    assert undo(client, change).json()["code"] == "already_undone"
    assert undo(client, 999).status_code == 404


def test_undoing_a_task_that_gained_subtasks_asks_first(client):
    written = add(client, "Essay")
    child = add(client, "Outline", parent_id=written["id"])["id"]
    assert undo(client, written["change_set_id"]).json()["code"] == "changed_since"
    assert undo(client, written["change_set_id"], force=True).status_code == 204
    assert client.get(f"/api/tasks/{child}").status_code == 404


def test_undoing_a_list_that_gained_tasks_keeps_them_in_inbox(client):
    made = client.post("/api/lists", json={"name": "College"}).json()
    task_id = add(client, "Essay", list_id=made["id"])["id"]
    assert undo(client, made["change_set_id"]).json()["code"] == "changed_since"
    undo(client, made["change_set_id"], force=True)
    assert get(client, task_id)["list_id"] == inbox_id(client)


def test_restored_task_from_a_deleted_list_lands_in_inbox(client):
    college = client.post("/api/lists", json={"name": "College"}).json()["id"]
    task_id = add(client, "Essay", list_id=college)["id"]
    deleted = client.delete(f"/api/tasks/{task_id}").json()
    client.delete(f"/api/lists/{college}")
    assert undo(client, deleted["change_set_id"]).status_code == 204
    assert get(client, task_id)["list_id"] == inbox_id(client)


def test_activity_shows_before_and_after(client):
    college = client.post("/api/lists", json={"name": "College"}).json()["id"]
    task_id = add(client, "Essay")["id"]
    patch(client, task_id, list_id=college)
    latest = client.get("/api/activity").json()[0]
    assert (latest["actor"], latest["summary"]) == ("user", 'Edited "Essay"')
    assert latest["items"][0]["fields"] == [
        {"field": "list_id", "before": "Inbox", "after": "College"}
    ]
    assert client.get("/api/activity", params={"actor": "ai"}).json() == []
