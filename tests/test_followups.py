"""Follow-ups: ``finish --next`` suggestions kept until the user decides."""

from __future__ import annotations

import json
import sqlite3

import pytest
from fastapi.testclient import TestClient

from ntasker import app as app_module
from ntasker import cli
from ntasker.app import app
from ntasker.db import get_conn, init_db, set_db_path


@pytest.fixture
def env(tmp_path, monkeypatch):
    path = tmp_path / "t.db"
    set_db_path(path)
    init_db(path)
    monkeypatch.delenv("NTASKER_URL", raising=False)
    # Belt and braces: a CLI path that opens the DB must never reach the real one.
    monkeypatch.setenv("NTASKER_DB", str(path))
    monkeypatch.setattr(app_module, "stop_session", lambda tid: True)
    monkeypatch.setattr(app_module, "changed_paths", lambda b: [])
    client = TestClient(app, base_url="http://127.0.0.1:8766")

    def add(title, project="x", fasttrack=0):
        with get_conn() as conn:
            return conn.execute(
                "INSERT INTO tasks (title, project, fasttrack) VALUES (?, ?, ?)",
                (title, project, fasttrack),
            ).lastrowid

    def finish(task_id, *nexts, status="ok"):
        r = client.post(f"/api/tasks/{task_id}/outcome", json={"status": status, "next_tasks": list(nexts)})
        assert r.status_code == 200, r.text

    return {"client": client, "add": add, "finish": finish, "path": path}


def _open(client, **params):
    return client.get("/api/followups", params=params).json()


def test_finish_on_plain_task_stores_followups_in_full(env):
    a = env["add"]("Source A")
    long_text = "Refactor the parser\n\nIt duplicates the lexer; " + "x" * 400
    env["finish"](a, long_text, "  ", "Docs", status="failed")
    items = _open(env["client"])
    assert [f["text"] for f in items] == [long_text, "Docs"]
    f = items[0]
    assert (f["source_task_id"], f["source_title"], f["project"]) == (a, "Source A", "x")
    assert f["state"] == "open" and f["outcome_id"] is None and f["created_at"]
    assert f["title"] == "Refactor the parser"
    assert f["body"].startswith("It duplicates the lexer") and f["body"].endswith("x" * 400)
    assert f"#{a} Source A" in f["description"]


def test_finish_on_fasttrack_links_outcome(env):
    a = env["add"]("A", fasttrack=1)
    env["finish"](a, "n1")
    (f,) = _open(env["client"])
    (o,) = env["client"].get("/api/outcomes").json()
    assert f["outcome_id"] == o["id"] and o["next_tasks"] == ["n1"]


def test_accept_creates_numbered_task_and_links_it(env):
    c = env["client"]
    a = env["add"]("Source", project="proj")
    env["finish"](a, "Do the thing\nwith details")
    (f,) = _open(c)
    r = c.post(f"/api/followups/{f['id']}/accept", json={"by": "ui"})
    assert r.status_code == 201
    task = r.json()
    assert task["id"] != a and task["project"] == "proj" and task["title"] == "Do the thing"
    assert task["description"].startswith("with details") and f"#{a} Source" in task["description"]
    assert _open(c) == []
    (done,) = c.get("/api/followups", params={"state": "accepted"}).json()
    assert done["task_id"] == task["id"] and done["decided_by"] == "ui" and done["decided_at"]
    # The source task lists it with its state.
    assert c.get(f"/api/tasks/{a}").json()["followups"][0]["state"] == "accepted"
    # Decided once -- a second accept / reject is refused.
    assert c.post(f"/api/followups/{f['id']}/accept", json={}).status_code == 409
    assert c.post(f"/api/followups/{f['id']}/reject", json={}).status_code == 409


def test_accept_with_edited_fields(env):
    c = env["client"]
    a = env["add"]("Source", project="proj")
    env["finish"](a, "Original")
    (f,) = _open(c)
    task = c.post(
        f"/api/followups/{f['id']}/accept",
        json={"title": "Edited", "description": "mine", "project": None, "priority": "high"},
    ).json()
    assert (task["title"], task["description"], task["project"], task["priority"]) == (
        "Edited", "mine", None, "high")


def test_failed_accept_leaves_followup_open(env):
    c = env["client"]
    a = env["add"]("Source")
    env["finish"](a, "X")
    (f,) = _open(c)
    assert c.post(f"/api/followups/{f['id']}/accept", json={"priority": "bogus"}).status_code == 400
    assert c.post(f"/api/followups/{f['id']}/accept", json={"depends": [999]}).status_code == 400
    assert [x["id"] for x in _open(c)] == [f["id"]]
    assert c.post("/api/followups/999/accept", json={}).status_code == 404


def test_reject_records_decision(env):
    c = env["client"]
    a = env["add"]("Source")
    env["finish"](a, "Nope")
    (f,) = _open(c)
    r = c.post(f"/api/followups/{f['id']}/reject", json={"by": "ui"})
    assert r.status_code == 200 and r.json()["state"] == "rejected"
    assert _open(c) == []
    (rej,) = c.get("/api/followups", params={"state": "rejected"}).json()
    assert rej["decided_by"] == "ui" and rej["decided_at"] and rej["text"] == "Nope"


@pytest.mark.parametrize("action", ["done", "archive", "delete"])
def test_followups_survive_source_lifecycle(env, action, monkeypatch):
    monkeypatch.setenv("NTASKER_KEEP_FOLLOWUPS", "on")
    c = env["client"]
    a = env["add"]("Source")
    env["finish"](a, "Keep me")
    if action == "done":
        c.patch(f"/api/tasks/{a}", json={"status": "done"})
    elif action == "archive":
        c.patch(f"/api/tasks/{a}", json={"archived": True})
    else:
        assert c.delete(f"/api/tasks/{a}").status_code == 204
    (f,) = _open(c)
    assert (f["text"], f["source_task_id"], f["source_title"]) == ("Keep me", a, "Source")
    assert c.post(f"/api/followups/{f['id']}/accept", json={}).status_code == 201


def test_project_filter(env):
    c = env["client"]
    env["finish"](env["add"]("A", project="p1"), "one")
    env["finish"](env["add"]("B", project=None), "two")
    assert [f["text"] for f in _open(c, project="p1")] == ["one"]
    assert [f["text"] for f in _open(c, project="__none__")] == ["two"]
    assert len(_open(c)) == 2


def test_task_list_carries_followups(env):
    c = env["client"]
    a = env["add"]("A")
    env["finish"](a, "s1", "s2")
    (task,) = [t for t in c.get("/api/tasks").json() if t["id"] == a]
    assert [f["text"] for f in task["followups"]] == ["s1", "s2"]


def test_migrates_run_outcome_next_tasks_once(env):
    path = env["path"]
    with sqlite3.connect(path) as conn:
        conn.execute("ALTER TABLE run_outcomes ADD COLUMN next_tasks TEXT NOT NULL DEFAULT '[]'")
        conn.execute("INSERT INTO tasks (id, title, project) VALUES (5, 'Old', 'p')")
        conn.execute(
            "INSERT INTO run_outcomes (task_id, title, project, status, next_tasks, created_at) "
            "VALUES (5, 'Old', 'p', 'ok', ?, '2026-01-02 03:04:05')",
            (json.dumps(["first", " ", "second"]),),
        )
        conn.execute(
            "INSERT INTO run_outcomes (task_id, title, project, status, next_tasks) "
            "VALUES (5, 'Old', 'p', 'failed', '[]')"
        )
    init_db(path)
    init_db(path)   # idempotent: runs exactly once
    items = _open(env["client"])
    assert [f["text"] for f in items] == ["first", "second"]
    assert items[0]["source_task_id"] == 5 and items[0]["project"] == "p"
    assert items[0]["created_at"] == "2026-01-02 03:04:05" and items[0]["outcome_id"]
    with sqlite3.connect(path) as conn:
        cols = [r[1] for r in conn.execute("PRAGMA table_info(run_outcomes)")]
    assert "next_tasks" not in cols


def _states(task_id):
    with get_conn() as conn:
        return [r["state"] for r in conn.execute(
            "SELECT state FROM followups WHERE source_task_id = ? ORDER BY id", (task_id,))]


def test_discard_deletes_open_followup_only(env):
    c = env["client"]
    a = env["add"]("Source")
    env["finish"](a, "Drop me", "Decided")
    drop, decided = _open(c)
    c.post(f"/api/followups/{decided['id']}/reject", json={})
    assert c.delete(f"/api/followups/{drop['id']}").status_code == 204
    assert c.delete(f"/api/followups/{drop['id']}").status_code == 404
    assert c.delete(f"/api/followups/{decided['id']}").status_code == 409
    assert _states(a) == ["rejected"]


def test_archive_deletes_undecided_followups(env):
    c = env["client"]
    a, b = env["add"]("Archived"), env["add"]("Stays")
    env["finish"](a, "Open one", "Rejected one")
    env["finish"](b, "Other task")
    c.post(f"/api/followups/{_open(c, source=a)[1]['id']}/reject", json={})
    c.patch(f"/api/tasks/{a}", json={"archived": True})
    assert _states(a) == ["rejected"]
    assert _states(b) == ["open"]


def test_auto_archive_deletes_undecided_followups(env):
    a = env["add"]("Old")
    env["finish"](a, "Forgotten")
    with get_conn() as conn:
        conn.execute("UPDATE tasks SET status = 'done', completed_at = '2000-01-01T00:00:00' WHERE id = ?", (a,))
    assert app_module.auto_archive_sweep() == 1
    assert _states(a) == []


def test_cli_archive_deletes_undecided_followups(env):
    a = env["add"]("Source")
    env["finish"](a, "Forgotten")
    assert cli.main(["patch", str(a), "--archived", "true"]) == 0
    assert _states(a) == []


# --- CLI ----------------------------------------------------------------------


@pytest.fixture
def via_client(env, monkeypatch):
    """Route the CLI's server calls through the test app."""

    def api_call(base, method, path, body=None, timeout=5.0):
        r = env["client"].request(method, path, json=body)
        return r.status_code, (r.json() if r.content else {})

    monkeypatch.setattr(cli, "_api_call", api_call)
    return env


def test_cli_list_accept_reject(via_client, capsys):
    env = via_client
    a = env["add"]("Source", project="p")
    env["finish"](a, "Take it", "Drop it")
    take, drop = _open(env["client"])

    assert cli.main(["followup", "list", "--json"]) == 0
    assert [f["text"] for f in json.loads(capsys.readouterr().out)] == ["Take it", "Drop it"]

    assert cli.main(["followup", "accept", str(take["id"]), "--priority", "high"]) == 0
    capsys.readouterr()
    assert cli.main(["followup", "reject", str(drop["id"])]) == 0
    assert cli.main(["followup", "reject", str(drop["id"])]) == 1   # already decided
    capsys.readouterr()

    assert _open(env["client"]) == []
    assert cli.main(["followup", "list", "--all", "--project", "p", "--json"]) == 0
    items = json.loads(capsys.readouterr().out)
    assert [(f["state"], f["decided_by"]) for f in items] == [("accepted", "cli"), ("rejected", "cli")]
    task = env["client"].get(f"/api/tasks/{items[0]['task_id']}").json()
    assert task["title"] == "Take it" and task["priority"] == "high" and task["project"] == "p"


def test_list_filters_by_search(env):
    a = env["add"]("Source")
    env["finish"](a, "Refactor the parser", "Write docs")
    assert [f["text"] for f in _open(env["client"], search="parser")] == ["Refactor the parser"]
    assert _open(env["client"], search="nomatch") == []


def test_duplicate_texts_are_skipped_per_project(env):
    a = env["add"]("A")
    b = env["add"]("B")
    other = env["add"]("C", project="y")
    env["finish"](a, "Extract the service", "extract  THE service")
    (f,) = _open(env["client"])
    env["client"].post(f"/api/followups/{f['id']}/reject", json={"by": "ui"})
    env["finish"](b, "Extract the service", "New one")
    env["finish"](other, "Extract the service")
    texts = sorted((x["project"], x["text"]) for x in _open(env["client"]))
    assert texts == [("x", "New one"), ("y", "Extract the service")]
