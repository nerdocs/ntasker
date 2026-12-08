# Follow-ups

An agent that notices further work while finishing a task reports it with `ntasker finish <id> --next "..."`
(repeatable). Every such suggestion -- from any task, fasttrack or not, whatever the run's status -- is stored as one
**follow-up** and kept until *you* decide on it. Agents only report; they never accept or reject.

## States

Each follow-up is in exactly one state:

| State      | Meaning                                                                                  |
|------------|------------------------------------------------------------------------------------------|
| `open`     | Waiting for your decision                                                                |
| `accepted` | A task was created from it; the follow-up points at that task (`task_id`)                |
| `rejected` | You rejected it; the decision (when, via `ui` / `cli` / `api`) is recorded, the row stays |

A suggestion whose text the project already has as a follow-up -- in any state, ignoring case and whitespace -- is
dropped on `finish`: a rejected suggestion is not asked again, an open or accepted one not twice.

A follow-up keeps its full text, its source task id and title, the project (taken from the source task) and the run
it came from (`outcome_id`, fasttrack runs only). It survives the source task being done or deleted.

### Undecided follow-ups

The setting **Keep undecided follow-ups** (`keep_followups`, ENV `NTASKER_KEEP_FOLLOWUPS`) is **off** by default.
Then an open follow-up is deleted -- not rejected, so an agent may suggest it again -- when

- the decision dialog of a **done** task is closed without deciding (**Discard all**, Esc, clicking outside), or
- its source task is archived (by hand, `ntasker patch --archived true`, or the auto-archive).

While the source task is not done yet, closing the dialog undecided keeps them open (**Decide later**), so the
dialog can be opened again. Accepted and rejected follow-ups are never deleted. With the setting on, undecided follow-ups stay open in the
follow-ups list for good, and the dialog's button reads **Decide later**.

## UI

### Decision dialog

The dialog lists a task's open follow-ups, **all unticked**. Tick what should become a task; per ticked follow-up,
**Fasttrack** creates the task as fasttrack and **Queue** appends it to the queue right away. **Create n task(s),
reject the rest** creates those tasks (suggested title, description and project, as with **Create task** below) and
rejects all others. For a done task, **Discard all** (or Esc / clicking outside) deletes every one. For a task still
being worked on -- or with **Keep undecided follow-ups** on -- the button reads **Decide later** and leaves every one
open. A pending worktree decision for
the task is asked right after.

### In the task's run view

As soon as the agent reports follow-ups, the conversation shows them in a card below the last turn -- no pop-up.
**Decide** opens the decision dialog, so follow-up tasks can be created while the task is being finished. The card
disappears once nothing is open.

### Deciding when closing a task

When you close a task on the main screen (status `done` -- checkbox, drag to Done) and it has open follow-ups, the
decision dialog opens. Closed from its own run view, no dialog opens -- the card there offers the decision. A task
closed elsewhere (CLI, fasttrack) shows no dialog.

### Follow-ups list

Open follow-ups appear in their own **Follow-ups** section below the queue and above the task list, filtered by the
sidebar's project filter and the search box (substring of the text). Each shows its text, the source as `#<id> <title>`
and its age. The section is hidden while there is nothing to decide.

- **Create task** opens the new-task form prefilled: title = the first line, description = the rest of the text plus
  a "Follow-up of #<id> <title>" line, project = the source task's project. Edit anything, then save -- saving
  creates the task and marks the follow-up `accepted` in one step. "Create a plain task instead" in the form drops
  the link to the follow-up.
- **Reject** records the decision; the entry leaves the section.

The source task's card carries a badge with its follow-ups (open count, or the total once all are decided); its
tooltip and the task's report dialog list them with their state.

## CLI

All `followup` commands talk to the running server.

```bash
ntasker followup list [--all] [--project P ...] [--json]   # open ones, oldest first; --all adds decided ones
ntasker followup accept <id> [--title T] [--description D] [--project P] [--priority PRIO]
ntasker followup reject <id>
```

## API

| Method | Path                               | Notes                                                                                          |
|--------|------------------------------------|------------------------------------------------------------------------------------------------|
| GET    | `/api/followups`                   | `state` (repeatable, default `open`), `project` (repeatable, `__none__` = no project), `source`, `search` (substring of the text) |
| POST   | `/api/followups/{id}/accept`       | Body = a task create body plus `by`; unset title/description/project default as in the UI. 201 + the new task; 409 unless open |
| POST   | `/api/followups/{id}/reject`       | Body `{by}` (`ui` / `cli` / `api`, default `api`). 409 unless open                              |
| DELETE | `/api/followups/{id}`              | Deletes an undecided follow-up (the dialog's **Discard all**). 204; 409 unless open            |

Every follow-up in a response carries `text`, the suggested task `title` / `body` / `description`, `source_task_id`,
`source_title`, `project`, `outcome_id`, `state`, `task_id`, `created_at`, `decided_at`, `decided_by`. Tasks from
`GET /api/tasks` and `GET /api/tasks/{id}` carry their own follow-ups as `followups`.

The run log (`GET /api/outcomes`) still lists a run's suggestions as `next_tasks`, read from the follow-ups; a
downstream task's seed lists them as "suggested follow-up" (see [task-queue.md](task-queue.md#fasttrack)).

## Why not inbox proposals

Inbox proposals (`tasks.proposed = 1`) are task rows. A follow-up as a proposal would take a task number per
suggestion, a rejection would have to leave a dead task behind to be recorded, and every task query already filters
proposals out. A follow-up is a note about a task, not a task: it gets its number only when accepted, and it has no
foreign key to `tasks`, so it outlives the source task.

## Migration

On the first start of this version, the suggestions stored in the run log (`run_outcomes.next_tasks`) become open
follow-ups, and that column is dropped. Suggestions that earlier versions received for non-fasttrack tasks were never
stored and cannot be recovered.
