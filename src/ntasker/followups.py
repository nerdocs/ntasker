"""Follow-ups -- the suggestions an agent reports with ``ntasker finish --next``.

Every suggestion of every ``finish`` (fasttrack or not, any status) becomes one
``followups`` row, kept until the *user* decides: ``open`` -> ``accepted`` (a
real task is created from it, ``task_id`` points at it) or ``rejected`` (the
decision is recorded, the row stays). Agents only report; they never accept or
reject. With the ``keep_followups`` setting off (the default), a follow-up left
undecided is deleted instead: when the decision dialog is dismissed, or when its
source task is archived (see :func:`discard_archived`).

Why a table of its own instead of reusing inbox proposals (``tasks.proposed``):
a proposal *is* a task row -- it would burn a task number per suggestion, a
reject would have to leave a dead task behind to be recorded, and every task
query already has to filter proposals out. A follow-up is a note about a task,
not a task: it gets its number only once accepted, and it survives the source
task's deletion because nothing references ``tasks`` by foreign key.

The schema lives in :mod:`ntasker.db`; the HTTP endpoints in :mod:`ntasker.app`
(``/api/followups``), the CLI in ``ntasker followup``.
"""

from __future__ import annotations

import sqlite3
from datetime import datetime, timezone

from ntasker.db import title_from_description
from ntasker.settings import get_keep_followups

STATES = ("open", "accepted", "rejected")
DECIDERS = ("ui", "cli", "api")


class FollowupError(Exception):
    """A follow-up that does not exist (``state`` None) or is already decided
    (``state`` = its decision). The caller words the message."""

    def __init__(self, followup_id: int, state: str | None = None) -> None:
        super().__init__(f"follow-up {followup_id}: {state or 'not found'}")
        self.followup_id = followup_id
        self.state = state


def record(
    conn: sqlite3.Connection,
    task: sqlite3.Row,
    texts: list[str],
    outcome_id: int | None = None,
) -> list[int]:
    """Store one open follow-up per non-empty text of ``task``'s ``finish``.

    Source title and project are copied, so the row stays readable after the
    source task is gone. The text is kept in full. A text the project already
    has as a follow-up -- in any state, compared by :func:`_norm` -- is
    skipped: a rejected suggestion is not asked again, an open or accepted one
    not twice. Returns the new ids.
    """
    seen = {
        _norm(r["text"])
        for r in conn.execute("SELECT text FROM followups WHERE project IS ?", (task["project"],))
    }
    ids = []
    for text in texts:
        text = text.strip()
        if not text or _norm(text) in seen:
            continue
        seen.add(_norm(text))
        cur = conn.execute(
            "INSERT INTO followups (source_task_id, source_title, project, outcome_id, text) "
            "VALUES (?, ?, ?, ?, ?)",
            (int(task["id"]), task["title"], task["project"], outcome_id, text),
        )
        ids.append(int(cur.lastrowid or 0))
    return ids


def _norm(text: str) -> str:
    """Duplicate key of a follow-up text: case and whitespace runs ignored."""
    return " ".join(text.split()).casefold()


def split_text(text: str) -> tuple[str, str]:
    """``(title, body)`` for a task made from ``text``: title = the first line
    (shortened at a word boundary if too long), body = the rest. A shortened
    title keeps the whole text in the body, so nothing is lost."""
    text = text.strip()
    title = title_from_description(text)
    first, _sep, rest = text.partition("\n")
    return title, (rest.strip() if title == first.strip() else text)


def to_dict(row: sqlite3.Row) -> dict:
    """JSON shape of a ``followups`` row, plus the suggested task ``title`` /
    ``body`` (see :func:`split_text`)."""
    title, body = split_text(row["text"])
    return {
        "id": row["id"],
        "source_task_id": row["source_task_id"],
        "source_title": row["source_title"],
        "project": row["project"],
        "outcome_id": row["outcome_id"],
        "text": row["text"],
        "title": title,
        "body": body,
        "state": row["state"],
        "task_id": row["task_id"],
        "created_at": row["created_at"],
        "decided_at": row["decided_at"],
        "decided_by": row["decided_by"],
    }


def query(
    conn: sqlite3.Connection,
    *,
    states: list[str] | None = None,
    projects: list[str] | None = None,
    source_task_id: int | None = None,
    search: str | None = None,
) -> list[dict]:
    """Follow-ups, oldest first. ``projects`` filters like the task list
    (``__none__`` = no project); ``search`` is a substring match on the
    suggestion text (like the task list's title/description search);
    empty/None filters mean "all"."""
    sql = "SELECT * FROM followups WHERE 1 = 1"
    params: list = []
    if states:
        sql += f" AND state IN ({', '.join('?' for _ in states)})"
        params += states
    if projects:
        named = [p for p in projects if p != "__none__"]
        parts = []
        if named:
            parts.append(f"project IN ({', '.join('?' for _ in named)})")
            params += named
        if "__none__" in projects:
            parts.append("project IS NULL")
        sql += f" AND ({' OR '.join(parts)})"
    if source_task_id is not None:
        sql += " AND source_task_id = ?"
        params.append(source_task_id)
    if search:
        sql += " AND text LIKE ?"
        params.append(f"%{search}%")
    rows = conn.execute(sql + " ORDER BY id", params).fetchall()
    return [to_dict(r) for r in rows]


def get_open(conn: sqlite3.Connection, followup_id: int) -> sqlite3.Row:
    """The open follow-up ``followup_id``; :class:`FollowupError` otherwise."""
    row = conn.execute("SELECT * FROM followups WHERE id = ?", (followup_id,)).fetchone()
    if row is None:
        raise FollowupError(followup_id)
    if row["state"] != "open":
        raise FollowupError(followup_id, row["state"])
    return row


def _now() -> str:
    # Same zone-less UTC format as SQLite's datetime('now') in created_at.
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def mark_accepted(conn: sqlite3.Connection, followup_id: int, task_id: int, by: str) -> None:
    """Record the accept: ``task_id`` is the task created from it."""
    conn.execute(
        "UPDATE followups SET state = 'accepted', task_id = ?, decided_at = ?, decided_by = ? "
        "WHERE id = ?",
        (task_id, _now(), by, followup_id),
    )


def reject(conn: sqlite3.Connection, followup_id: int, by: str) -> dict:
    """Record the user's reject; the row stays. Returns the updated row."""
    get_open(conn, followup_id)
    conn.execute(
        "UPDATE followups SET state = 'rejected', decided_at = ?, decided_by = ? WHERE id = ?",
        (_now(), by, followup_id),
    )
    return to_dict(conn.execute("SELECT * FROM followups WHERE id = ?", (followup_id,)).fetchone())


def discard(conn: sqlite3.Connection, followup_id: int) -> None:
    """Delete the open follow-up ``followup_id`` -- left undecided, not kept."""
    get_open(conn, followup_id)
    conn.execute("DELETE FROM followups WHERE id = ?", (followup_id,))


def discard_archived(conn: sqlite3.Connection) -> int:
    """Delete the open follow-ups of every archived source task, unless the
    ``keep_followups`` setting is on. Returns the number deleted."""
    if get_keep_followups():
        return 0
    return conn.execute(
        "DELETE FROM followups WHERE state = 'open' AND source_task_id IN "
        "(SELECT id FROM tasks WHERE archived = 1)"
    ).rowcount


def texts_by_outcome(conn: sqlite3.Connection, outcome_ids: list[int]) -> dict[int, list[str]]:
    """Follow-up texts per run outcome id -- a run log entry's ``next_tasks``."""
    if not outcome_ids:
        return {}
    rows = conn.execute(
        f"SELECT outcome_id, text FROM followups WHERE outcome_id IN "
        f"({', '.join('?' for _ in outcome_ids)}) ORDER BY id",
        outcome_ids,
    ).fetchall()
    out: dict[int, list[str]] = {}
    for r in rows:
        out.setdefault(int(r["outcome_id"]), []).append(r["text"])
    return out


def by_source(conn: sqlite3.Connection, task_ids: list[int]) -> dict[int, list[dict]]:
    """Every follow-up (any state) per source task id, oldest first -- the
    task card's list."""
    if not task_ids:
        return {}
    rows = conn.execute(
        f"SELECT * FROM followups WHERE source_task_id IN "
        f"({', '.join('?' for _ in task_ids)}) ORDER BY id",
        task_ids,
    ).fetchall()
    out: dict[int, list[dict]] = {}
    for r in rows:
        out.setdefault(int(r["source_task_id"]), []).append(to_dict(r))
    return out
