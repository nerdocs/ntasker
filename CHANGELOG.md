# Changelog

All notable changes to ntasker.

Format: [Keep a Changelog](https://keepachangelog.com), SemVer.

## [3.26.3] — 2026-12-12
xterm view: Shift+Enter (not Ctrl+Enter) inserts a newline.

## [3.26.2] — 2026-12-11
xterm view: Ctrl+Enter inserts a newline.

## [3.26.1] — 2026-12-08
Follow-ups card: X rejects all suggestions; new-task form closes after creating a follow-up; `lock rm` withdraws waiting requests; lock requests of paused tasks are kept.

## [3.26.0] — 2026-12-08
Queue: edit/hold waiting entries, flag and explain entries above their own dependency, lock waiters in own column, full title on hover; `wait-for --lock`; follow-ups kept until task is done.

## [3.25.0] — 2026-12-07
Follow-ups: card in run view, fasttrack + queue toggle, decide on close; locks show waiting requests; `ntasker run --project` quick run from a terminal.

## [3.24.0] — 2026-11-30
Conversation: a subagent's final report shows folded and with Markdown, no longer as a peer message that buries the result.

## [3.23.0] — 2026-11-30
Follow-ups: every `finish --next` suggestion is kept until you create a task from it or reject it.

## [3.22.2] — 2026-11-20
Conversation: multi-select questions take picks and free text together; their answers reach the terminal again.

## [3.22.1] — 2026-11-13
Conversation: tidier decision card; free-text answer gets its own radio and is picked by typing.

## [3.22.0] — 2026-11-08
Conversation: Tab takes Claude's suggested next prompt; trust and import prompts answered in the pane.

## [3.21.0] — 2026-10-26
Conversation: copy button on code, run button for one-line "!" commands; context size read from statusline.

## [3.20.1] — 2026-10-22
Run view: files outside the workspace open in the viewer when the run touched them; diff loads once; German fixes.

## [3.20.0] — 2026-10-22
Running task: attach files (images, PDFs ...), tasks, skills and docs from the reply box; uploads swept on archive.
Run view: files outside the repo and local file links in answers open in the viewer instead of the diff.

## [3.19.0] — 2026-10-20
Reply with a pasted image is sent on the first click, also for large images (waits until Claude Code attached it).
Settings list all open items and fix them at once.

## [3.18.0] — 2026-10-19
Update button finds `uv` outside the service PATH (launchd); run `uv tool upgrade ntasker` once.
Usage limit: nTasker detects it, logs `limit` and pauses the run instead of blocking; resumes all after reset.

## [3.17.0] — 2026-10-17
Agent sessions message each other and queue for project locks; interrupt and queue replies in Verlauf.

## [3.16.2] — 2026-10-16
Queue: run button on the task card; agent logo next to the task id.

## [3.16.1] — 2026-10-16
Self-update: local uv tool installs switch to PyPI; editable installs reinstall from their checkout.

## [3.16.0] — 2026-10-14
New-task button with folded form options; agent button labelled by action; wheel ships .mo catalogs.

## [3.15.0] — 2026-10-13
Reports optional via global setting; run view sends with fresh context; hooks ignore subagent steps.

## [3.14.0] — 2026-10-11
Run view: answer the agent's questions directly in the conversation.
Run view: quick prompt chips below the terminal; task heading and update-report button.
Run view: reply box grows, accepts pasted/dropped images and voice dictation.
Worktrees: tracked worktrees with an end decision.
Queue planner: plan the picked tasks and record their dependencies.
Queue: project-less tasks run in parallel; *Start now* for waiting entries.
Task menu: one agent button, edit and a menu per task, fasttrack and draft toggles.
Workspace: documents grouped by project, sortable.
Fix: long input is written to the PTY in full; live updates seed the change token before the first fetch.

## [3.13.0] — 2026-10-09
Runs: conversation view -- a run tab shows prompt/answer turns from the transcript, with reply box, steps and tokens.
Runs: the report sits in a pane beside the conversation, reloads live and says when the conversation went on after it.
Runs: a blocker card in the conversation when the agent cannot work (usage limit, login, billing, API unreachable).
Runs: *Stop* in the run view is *Pause* -- it always ended the session resumably.
Sidebar: *New project* dialog (directory under the projects base, optional `git init` and agent start, sidebar group).
Sidebar: project search by name or group, including empty projects.

## [3.12.0] — 2026-10-03
Inbox: shown as a list above the queue; a proposal can be answered to re-triage it.
Inbox: compact header matching the queue.
Sidebar: tag cleanup button in the project rail.
Finish: `ntasker finish` releases the task's directory locks.

## [3.11.0] — 2026-09-25
Voice: dictate into the inbox field too -- a mic button in its input group (new `inbox_capture` plugin slot).
Inbox: project summaries are filled by their own background loop -- a note is no longer queued behind them.
Kanban: readable cards -- id and actions on one row, the title full-width below, columns no thinner than 11rem.
Claude plugin: the subscription's 5-hour and weekly usage limits as meters in the topbar (`/api/claude/usage`).
Inbox: capture a raw idea (topbar, Ctrl+K, `ntasker in`); a stateless `claude -p` triage proposes title, prompt and
project from a summary catalog -- one click to accept.
Inbox: proposal actions are icon buttons now, with an added `Accept + Run` that queues the task right away.

## [3.10.0] — 2026-09-24

Sessions: carry on with a terminal conversation -- `/task` reports its id, `ntasker adopt`, and a board dialog of the
sessions running elsewhere right now.
Queue: fasttrack tasks commit + finish themselves via `ntasker finish`; run log of outcomes; seeds chain dep results.
Projects: optional misc project (`misc_project`) pinned under Cross-project; `misc_no_memory` = no Claude auto memory.
Queue: `Plan queue` / `ntasker queue plan` -- an agent session orders the queue and starts it; one planner at a time.
Runs: open tasks with a stored session get a resume button next to Run -- continue the conversation, don't restart.
Runs: `ntasker run <id> [--open]` -- the board's run button from a terminal; prints the lane position + run URL.

## [3.9.0] — 2026-09-21
Projects: stale Claude projects (working dir missing/empty) shown dimmed; row menu deletes them incl. tasks.

## [3.8.0] — 2026-09-21
Tasks: per-task model override (`--model`, GUI field); new-task form reordered (title first, tools row).
Voice: `vosk>=0.3.44` floor -- 0.3.45 ships no macOS wheel, so `ntasker[voice]` now installs on macOS.

## [3.7.1] — 2026-09-21
Terminal: Ctrl+V uses the browser's native paste event instead of the Clipboard API (no Firefox "Paste" popup).

## [3.7.0] — 2026-09-21
Agents: per-agent model setting (`claude_model`, `opencode_model`, `pi_model` / `NTASKER_<KEY>_MODEL`) passed as `--model`.
Settings: quick-prompt editor as cards with a growing prompt field; plugin text settings can offer suggestions.

## [3.6.2] — 2026-09-20
Terminal: `Ctrl+V` and middle-click paste the clipboard; `Ctrl+C` with a selection copies instead of interrupting.
Settings: per-agent run rules are editable (textarea + reset to default); quick prompts use a textarea.

## [3.6.1] — 2026-09-19
UI: agent session indicator lives inside the agent button.

## [3.6.0] — 2026-09-18
Plugins: *Install now* button installs a plugin's missing `ntasker[<extra>]` packages from the settings card.
Extras in a `uv tool` home are installed via `uv tool install 'ntasker[<extra>]'`, so `uv tool upgrade` keeps them.
Settings: `quicktasks_bypass_lanes` (default on) -- Quicktasks start at once, outside the project lanes and locks.
Sidebar: Quicktask -- one-line prompt + go button in the project row menu starts the agent with it directly.
Workspace: per-tab URLs; skills open in a view/edit modal.
Tasks: draft flag -- a parked idea that is never queued or started (`/task` loader refuses it).
Task form: *Also locks* is a combobox; sidebar projects drop onto it, task cards onto *Depends on*.
UI: back button always left of the page title; wider diff modal; readable diff text and stronger add/del tint.

## [3.5.0] — 2026-09-17
Settings: `auto_archive_days` archives done tasks older than N days automatically (default 30, 0 = off).
Run view: the terminal refits whenever its host resizes; the scrollbar is always visible.

## [3.4.1] — 2026-09-17
Workspace: Markdown viewer gets "Export to Word" (`.docx` via pandoc) and "Copy text" buttons.

## [3.4.0] — 2026-09-17
Settings: install or update an agent's `/task` integration with one click on its plugin card.
Settings: red dot on the cog, the Plugins rail and the agent card when a `/task` integration is missing or outdated.
Feature: a task started via `/task` in a terminal is locked in the UI (greyed card, stamp, no run button) while it runs.
Run view: diff view for a task's run.
Run button marks the task wip immediately; group checkbox toggles the whole project family.
Fix: an exited run tab is dropped when leaving it.

## [3.3.1] — 2026-09-15
Run view: "Report" button splits the tab -- terminal left, the task's report right, draggable divider.
Fix: Stop always ends a session -- even when a detached grandchild keeps the PTY open after the agent exited.

## [3.3.0] — 2026-09-15
Quick prompts and run buttons in the run view; resume ended queue runs, auto-resume after restart; changelog on the info page.
Perf: drop indicator painted straight onto the hovered card (no per-card re-render on dragover); view switch renders once.
Queue: run buttons and quick run append to the queue -- the running task stays on top, new ones line up below.
Feature: bash/zsh completion for the CLI -- `ntasker completion <shell> --install` or via Settings → Maintenance.

## [3.2.2] — 2026-09-14
Fix: `status=done` kills the task's session again (any path: UI, API, CLI) -- the tab no longer resurfaces.
Fix: workspace sidebar sections are restored before first paint (no collapse flicker).

## [3.2.1] — 2026-09-14
Fix: workspace sidebar rows (team, skills, knowledge, documents) turned white-on-white on hover.

## [3.2.0] — 2026-09-14
Voice plugin: local dictation via Vosk with model catalog, background download and spoken punctuation (de/en).
Settings page reworked into tabs; every plugin gets its own card with switch and settings on the Plugins tab.
Fix: workspace sidebar sections never expanded.

## [3.1.2] — 2026-09-14
Queue: only `done` finishes a run; nTasker never kills a session (not on hand-off, done or delete).

## [3.1.1] — 2026-09-14
Workspace editor splits front matter into one field per key (agents, skills, notes); fix task creation buttons.

## [3.1.0] — 2026-09-14
Task report: `tasks.report`/`report_at`, `ntasker report <id>`, `patch --report`; card icon opens a Markdown modal.
Queue: only the agent's own hand-off or `done` end a run; an ended session stays queued, flagged, blocking its lane.
Context picker rows toggle attach/detach; an image pasted into a description is stored and attached as a file.
Run buttons and the sidebar quick run now enqueue at the front; the queue is the only way to start a session.
Directory locks: `tasks.locks`, cross-repo start condition, `ntasker lock add|rm|list`, `dir_locks`/`require_clean`.
Claude Code hooks via `--settings`: explicit waiting/running state and a PreToolUse guard for unlocked dirs.
Removed: per-task queue button, "Active projects" bar, `compact_seed` setting, `claude-run/defaults` endpoint.

## [3.0.0] — 2026-09-13
Plugin architecture with switchable agents and features; the drfoehn fork's workspace and task context merged.
Task queue: a queue button per task hands it to ntasker, which runs the queue unattended, one task per project.
CLI: `ntasker queue list|add|rm|clear|start|pause` to drive the task queue from a terminal.
Queue panel shows one column per project -- one lane per concurrent run, each with its own order.
Set a dependency by dropping a task on the middle of another, on the board or across queue columns; undo via toast.
Fixed `ntasker restart`: delegates to the installed service instead of squatting its port, and detaches otherwise.
The settings restart button now waits for a genuinely new process (`/healthz` reports a `boot_id`) instead of any reply.
Fork migration: `project_categories` table folds into `project_groups` on boot; guide in docs/migrating-from-fork.md.
Workspace plugin: team (Claude Code subagents), skills, knowledge base, documents -- page, sidebar, file viewer.
Task context plugin: attach files, notes, personas, skills and MCP servers to a task; agent briefing carries them.
Plugin architecture: agents (claude/opencode/pi) are switchable plugins; `plugins_disabled` setting, `/api/plugins`.
Sidebar row menu gains **Board**: kanban narrowed to that project with all phases.
Hidden projects moved to a table: `GET /api/projects` reports `hidden`, `PUT /api/projects/hidden` toggles it.
Fixed `ntasker stop` misreporting "no server running" on a port held by a foreign, non-accepting listener.

## [2.21.0] — 2026-09-03
CLI: `ntasker start` as an alias for `serve`, plus a new `ntasker restart` (stop + start).

## [2.20.1] — 2026-09-02
Runs without a project start in `no_project_dir` / `projects_base` instead of home, where Claude blocks on its trust prompt.

## [2.20.0] — 2026-08-28
Security: origin guard rejects cross-origin writes and WebSocket upgrades (CSRF + DNS rebinding).

## [2.19.5] — 2026-08-26
Skill description trimmed to 928 chars so it stays under the 1024-char frontmatter limit.

## [2.19.4] — 2026-07-28
Run-view tabs follow a task title that changes mid-session (placeholder task getting its real name).

## [2.19.3] — 2026-07-26
Info page wording: tracker for your "AI coding agent tasks" instead of "Claude Code tasks".

## [2.19.2] — 2026-07-26
Real branding: logo in the navbar of every page, brand lockup on the info page (light/dark variant).

## [2.19.1] — 2026-07-26
Packaging metadata: PyPI keywords, trove classifiers, author, readme and an AI-agent-oriented description.

## [2.19.0] — 2026-07-26
Tasks in a project that already has a live agent session are shown desaturated and faded, with a tooltip — advisory
only, they stay fully interactive.

## [2.18.0] — 2026-07-26
Quick run: the agent logo on a sidebar project row starts an agent there with an empty prompt; it names the
task itself (Claude Code and pi).

## [2.17.1] — 2026-07-20
Enlarged the edit-task modal (xl width) and its description field; drag-dropped files are accepted in the agent terminal.

## [2.17.0] — 2026-07-10
Drop lib-based title suggestion (YAKE/TextRank); title is now optional and falls back to the description start.

## [2.16.0] — 2026-07-04
Stale-page banner: open pages detect a newer server version after `self-update` and offer a one-click reload.

## [2.15.0] — 2026-07-03
Opt-in `compact_seed` setting: task data inlined into the session seed, skipping the /task loader — faster local runs.

## [2.14.0] — 2026-07-01
Agent-agnostic runs (Claude/OpenCode/Pi); drag-and-drop sortable tasks; new project dirs on run; project chips into sessions; settings radio/number widgets.

## [2.13.0] — 2026-06-29
Run-view session tabs + project quick-add; ranked project-field autocomplete & running-project chips; ENTER-to-save dialogs.

## [2.12.0] — 2026-06-28
`ntasker service restart` (deploy hook); defers while task sessions run; settings restart button disables + warns.

## [2.11.0] — 2026-06-28
`ntasker service install/uninstall/status` (systemd + launchd) and `ntasker self-update`; `update_command` setting.

## [2.10.0] — 2026-06-28
Tag management page + chip caret-nav, card mark-done icon, Tab tag-complete; fixes: kill Claude on done, tag pane layout.

## [2.9.0] — 2026-06-28
Search box moved to the top-right of the page-header (page-actions), compact width.

## [2.8.0] — 2026-06-27
Claude sessions are flagged per task: amber "waiting for input", tinted "running"; the busy indicator self-heals.
Run button shows the Claude logomark and is hidden on done tasks; `/task` can `/cd` into the project dir.
New Settings switch: auto mode runs Claude without permission prompts (with a clear danger warning).

## [2.7.0] — 2026-06-27
Run with Claude: a per-task button opens the real interactive Claude Code TUI (PTY + xterm.js) right in the web UI.
Sessions run in the background and reattach; marking a task done ends its session.

## [2.6.0] — 2026-06-26
Projects sidebar hides projects with no open tasks by default; a "Show empty projects" switch brings them back.

## [2.5.3] — 2026-06-25
Live updates: the web UI refreshes itself on any CLI/API change (polls `/api/changes`, reloads only on change).
New-task form is a collapsed accordion; Tags + "Depends on" share one row; focus jumps to the Project field on open.

## [2.5.2] — 2026-06-25
CLI accepts task IDs with a leading `#` (`ntasker patch #311`); skill/`/task` loader clarify ID form for CLI vs. HTTP.

## [2.5.1] — 2026-06-25
Skill: loads on "open tasks" questions and suggests the current project's next tasks ranked by urgency.

## [2.5.0] — 2026-06-25
`/task` warns on a project mismatch (cwd not in the task's project), asks, and sets `phase=wip` only after confirmation.
New setting `projects_base`: discovered Claude projects appear relative to it (`~/Projekte/medux` → `medux`).
Fixes: `~/.claude` symlink no longer resolved; depends badge only when there are dependencies; dependency-dropdown spacing.

## [2.4.0] — 2026-06-25
Skill/command: Claude may set tasks to `status=done` when the user explicitly asks (still never autonomously).

## [2.3.0] — 2026-06-23
Task dependencies: `depends` (n:m, acyclic) with autocomplete input, blocked badge, API and CLI support.

## [2.2.0] — 2026-06-22
`/task <id>` automatically sets the task to `phase=wip` ("In Progress") on start; skipped for archived/done tasks.

## [2.1.1] — 2026-06-22
Fix: a task created via the UI under an active filter was silently hidden -- now a success toast or a "hidden by filter" hint.

## [2.1.0] — 2026-06-15
Projects are discovered from `~/.claude/projects` (`/`-path names); `projects list|migrate` CLI; `/api/projects` as a union.

## [2.0.0] — 2026-05-18
**Breaking:** projects are no longer filesystem symlinks -- they are derived from the tasks themselves.
- breaking: setting `projects_dir` + ENV `NTASKER_PROJECTS_DIR` + the filesystem-scan logic in `list_projects()` removed outright. `validate_projects_dir` validator gone; `init_db()` idempotently deletes existing `projects_dir` DB rows on boot so no stale entry lingers in the settings UI.
- breaking: response header `X-Settings-Missing: projects_dir` is gone. Frontend banner "Please configure the projects directory..." removed.
- feat: `/api/projects` now builds the project list from `SELECT DISTINCT project FROM tasks`. Projects come into being implicitly when a task is created with any `project` name and disappear automatically once the last task stops referencing them. No project leftovers.
- feat: the server normalizes `project` values (trim; empty string → NULL) on POST and PATCH so no phantom entry appears in the sidebar.
- feat: frontend: project `<select>` → free-text input with `<datalist>` autocomplete (all existing project names). Creating a new project is a side-effect of saving the task.
- feat: delete a task straight from the edit modal (btn-ghost-danger in the footer, confirm dialog). The backend never had the restriction -- now available in the UI too. The list delete button stays archived-only for safety.
- feat: new CLI command `ntasker delete <id>` with `--yes` for scripts. Works regardless of archived state.
- feat: cache-buster for `/static/` files is now `<__version__>-<mtime>` instead of just `<__version__>` -- browsers reliably reload changed `app.js`/`style.css`, even within the same release window.
- feat: page wrapper switched to `container-fluid`; content now uses the full browser width instead of being cut off at `container-xl` (≈1320 px).
- feat: SKILL.md instructs Claude to pick a sensible project name from the working-directory context when creating tasks (on user request) and to reuse existing names.

## [1.5.0] — 2026-05-18
- feat: kanban view alongside the classic task list. View toggle in the page header (Task list / Kanban). 4 columns Planned -> In Progress -> Review + a collapsible Done column (HTML5 drag & drop, PATCH on drop). Clicking a card title toggles the description (as in the list).
- feat: new setting `default_view` (`list` | `kanban`, default `list`; ENV `NTASKER_DEFAULT_VIEW`) sets the initial view on a fresh browser; `localStorage` keeps the user's choice afterwards.
- feat: phase vocabulary redefined -- `planned` -> `wip` -> `review`. `later` and NULL are idempotently migrated to `planned` in `init_db()`; `phase` is now `NOT NULL DEFAULT 'planned'`. The API still accepts `phase=null` (coerced to `planned`) for pre-1.5 clients.
- feat: SKILL.md + `/task <id>` switched to a review handoff -- on finishing an assigned task Claude now sets `phase=review` automatically. Status=done and archiving stay user-only. Fully out-of-the-box: `ntasker install-claude-assets` deploys the new skill version.
- docs: `docs/kanban.md` -- phase mapping, DnD semantics, default_view resolution order, migration notes.

## [1.4.1] — 2026-05-18
- feat: `/task` loader auto-starts the server via `ntasker serve --detach` when the API call fails; web UI becomes available as a side-effect. SKILL.md documents the same pre-probe pattern for direct curl calls.

## [1.4.0] — 2026-05-17
- feat: `ntasker serve --detach` + `GET /healthz` enable lazy auto-start from the Claude Code skill (cross-platform: POSIX `start_new_session`, Windows `DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP`); idempotent -- probes `/healthz` before spawning. New `python -m ntasker` entry.

## [1.3.0] — 2026-05-02
- feat: full i18n (en/de) for templates, CLI, and Alpine frontend; setting `language = auto|en|de` (default `auto`) reads `Accept-Language` when `auto`. `gettext` + Babel; catalogs under `src/ntasker/locale/`. Make targets `i18n-extract / i18n-update / i18n-compile / i18n`.
- fix: `ntasker serve --reload` (and direct `uvicorn ntasker.app:app` imports) crashed at startup with `init_db called without DB_PATH set` -- lifespan now re-resolves the DB path itself; CLI propagates `--db` via `NTASKER_DB` so the reload-worker subprocess inherits it.

## [1.2.3] — 2026-05-02
- feat: serve vendor assets via CDN by default with SRI; opt-in local cache via `ntasker assets fetch`.

## [1.2.2] — 2026-05-02
- Fixed: /task with #-prefix argument was eaten by bash comment parsing -- $ARGUMENTS now quoted in slash-command template.

## [1.2.1] — 2026-05-01
- Changed: /task workflow now asks for explicit user confirmation before marking a task as done (no autonomous status writes).

## [1.2.0] — 2026-05-01
- Changed: generalised packaged Claude Code assets (skill + slash-command template) -- removed user-specific routing and paths.
- Changed: documentation polished -- "nerdocs Tracker" -> "nTasker", path examples generic.
- Added: AGPL-3.0-or-later license (LICENSE file + pyproject metadata).
- Docs: README explains how `projects_dir` is interpreted (subdirs/symlinks become Projects, on-demand read).
- Fixed: `/task` accepts both "187" and "#187" as argument.
- Added: clicking a task ID copies "/task #<id>" to clipboard for direct paste into Claude Code.
- Note: existing installs see drift in `task.md` after upgrade; run `ntasker install-claude-assets --force` to apply (backup is created automatically).

## [1.1.0] — 2026-05-01
- Added: `install-claude-assets` CLI for installing Claude Code skill and slash-command (`--command-name`, `--force`, `--dry-run`, `--check`, `--claude-home`).
- Added: `GET /api/claude-assets/status` endpoint and read-only Settings UI card.
- Added: drift warning at server boot when installed Claude assets are stale.

## [1.0.0] — 2026-05-01
- BREAKING: Renamed package from nerdocs-tracker to ntasker.
- BREAKING: DB path moved to platformdirs default — see migration note in README.
- Added: CLI with subcommands (init, serve, list, show, add, done, patch, tag-add, tag-rm, stats, config).
- Added: Settings KV-store with /settings UI page and /api/settings endpoints.
- Added: projects_dir is now configurable (Settings UI or NTASKER_PROJECTS_DIR env).
- Changed: src-Layout (PyPA standard).

## [0.4.0] — 2026-05-01
- New field `priority` (low/normal/high/critical) with sidebar filter and badge.

## [0.3.4] — 2026-05-01
- Version badge moved from page-title to navbar-brand (top bar, next to "nerdocs Tracker").

## [0.3.3] — 2026-05-01
- Version badge in page header (next to "Aufgaben" title).

## [0.3.2] — 2026-05-01
- Bugfix: cache-buster `?v=<version>` on all assets + `Cache-Control: no-store`; resolves browser-cache phantom buttons.

## [0.3.1] — 2026-05-01
- Bugfix: trash-button visibility bound to `task.archived` (data truth) instead of `tab === 'archive'`.

## [0.3.0] — 2026-05-01
- Tag-cleanup button (`POST /api/tags/cleanup`) in page header.
- Phase filter as multi-select sidebar checkboxes; new `/api/phases` endpoint.
- Phase combobox removed from page body.

## [0.2.0] — 2026-05-01
- Clickable project / phase / tag badges toggle filters.
- Generic tags per task with autocomplete; `tags` + `task_tags` schema; `/api/tags` endpoint; multi-OR tag filter combined AND with project.
- Sidebar open-task counts per filter entry; `/api/projects` enriched.
- `source` column dropped (DB + UI).

## [0.1.1] — 2026-05-01
- Vendored Tabler / Tabler-Icons / AlpineJS to `static/vendor/`; offline-capable, no CDN at runtime.
- Multi-project filter sidebar (left) with checkboxes, `__none__` sentinel for NULL project.
- Task IDs prominent (`#<id>` monospace badge before title) with click-to-copy + toast.
- New endpoints: `GET /api/tasks/{id}`, `GET /api/stats`.

## [0.1.0] — 2026-05-01
- Initial release: FastAPI + SQLite + AlpineJS + Tabler.
- Schema: `tasks(id, project, title, description, status, phase, created_at, completed_at, archived)`.
- Three tabs: open / done / archive. Project filter, phase filter, full-text search.
- Bind 127.0.0.1:8766, single-user, no auth.
