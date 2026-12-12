/* ntasker -- Alpine state. */

// localStorage keys (namespaced under 'ntasker.*').
// NOTE: legacy keys from the pre-1.0.0 'nerdocs-tracker' package name are
// still read once on first boot and silently migrated; see
// migrateLegacyLocalStorage(). Kept in place so existing installs keep
// their filter selections across the rename.
const LS_KEY_PROJECT_FILTER = 'ntasker.projectFilter';
const LS_KEY_TAG_FILTER = 'ntasker.tagFilter';
const LS_KEY_PHASE_FILTER = 'ntasker.phaseFilter';
const LS_KEY_PRIORITY_FILTER = 'ntasker.priorityFilter';
const LS_KEY_THEME = 'ntasker.theme';
// View-mode + kanban Done-column collapsed flag live in localStorage so a
// user's last choice survives navigation; the server-supplied default
// (`default_view` setting) only kicks in on a fresh browser.
const LS_KEY_VIEW_MODE = 'ntasker.viewMode';
// Task ordering mode ('priority' | 'manual'). Default is 'priority'; a
// drag&drop reorder flips it to 'manual' and the page-action button flips
// it back. Persisted so the choice survives reloads.
const LS_KEY_SORT_MODE = 'ntasker.sortMode';
const LS_KEY_KANBAN_DONE_COLLAPSED = 'ntasker.kanbanDoneCollapsed';
const LS_KEY_SHOW_EMPTY_PROJECTS = 'ntasker.showEmptyProjects';
const LS_KEY_FORM_MORE_OPEN = 'ntasker.formMoreOpen';
// Follow-ups card on the task page: unfolded by default.
const LS_KEY_FOLLOWUPS_OPEN = 'ntasker.followupsOpen';
const LS_KEY_EXPANDED_PROJECT_GROUPS = 'ntasker.expandedProjectGroups';
const LS_KEY_SHOW_HIDDEN_PROJECTS = 'ntasker.showHiddenProjects';
// Sidebar tree: a project name is split at the first of these to find the
// family it belongs to ("thrito-meta" -> "thrito").
const PROJECT_GROUP_SEP = /[-_/]/;
// Sidebar width in px, set by dragging the splitter next to the sidebar.
const LS_KEY_SIDEBAR_WIDTH = 'ntasker.sidebarWidth';
const SIDEBAR_WIDTH_DEFAULT = 280;
const SIDEBAR_WIDTH_MIN = 180;
const SIDEBAR_WIDTH_MAX = 600;

// Sidebar width from storage/drag, clamped to the sane range; anything
// unparsable falls back to the default.
function clampSidebarWidth(raw) {
    const n = Number.parseInt(raw, 10);
    if (Number.isNaN(n)) return SIDEBAR_WIDTH_DEFAULT;
    return Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, n));
}

// Side panes in the run view -- the task's report, and the terminal beside
// the conversation in split mode: their widths in px, set by dragging the
// splitter on the pane's left edge.
const LS_KEY_RUN_REPORT_WIDTH = 'ntasker.runReportWidth';
const LS_KEY_RUN_TERM_WIDTH = 'ntasker.runTermWidth';
// View per run tab ({taskId: 'chat'|'split'|'terminal'}), trimmed to the
// RUN_MODES_KEEP most recent tasks.
const LS_KEY_RUN_MODES = 'ntasker.runModes';
const RUN_MODES_KEEP = 50;
const RUN_MODE_DEFAULT = 'split';
// How long a `/clear` gets to reset the session before "Send using fresh
// context" types the reply into it -- typed too early, it can get lost.
const CLEAR_SETTLE_MS = 3000;
// A queued reply typed in at the end of a turn needs a poll or two before the
// server reports the session busy again -- no second one goes in meanwhile.
const QUEUE_RESEND_MS = 8000;
let _convQueueSeq = 0;
const RUN_PANE_WIDTH_DEFAULT = 480;
const RUN_PANE_WIDTH_MIN = 260;
const RUN_PANE_WIDTH_MAX = 1400;

// Read a File as base64 (no data: URL prefix), for a websocket `file` message.
function _fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',', 2)[1] || '');
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

function clampRunPaneWidth(raw) {
    const n = Number.parseInt(raw, 10);
    if (Number.isNaN(n)) return RUN_PANE_WIDTH_DEFAULT;
    return Math.min(RUN_PANE_WIDTH_MAX, Math.max(RUN_PANE_WIDTH_MIN, n));
}

// Legacy keys used pre-1.0. Migrated to the ntasker.* namespace once.
const LEGACY_KEYS = {
    'nerdocs.tracker.projectFilter': LS_KEY_PROJECT_FILTER,
    'nerdocs.tracker.tagFilter': LS_KEY_TAG_FILTER,
    'nerdocs.tracker.phaseFilter': LS_KEY_PHASE_FILTER,
    'nerdocs.tracker.priorityFilter': LS_KEY_PRIORITY_FILTER,
    'tracker.theme': LS_KEY_THEME,
};

function migrateLegacyLocalStorage() {
    for (const [old, current] of Object.entries(LEGACY_KEYS)) {
        if (localStorage.getItem(current) === null) {
            const v = localStorage.getItem(old);
            if (v !== null) localStorage.setItem(current, v);
        }
        // Keep the legacy key in place for one release for safety; harmless dead weight.
    }
}
migrateLegacyLocalStorage();

// i18n helper -- mirrors the Alpine $i18n magic property registered in
// the template. Falls back to the key itself when no translation exists,
// so ad-hoc usage during development stays visible (and obvious).
function _i(key, params) {
    let s = (window.__i18n && window.__i18n[key]) || key;
    if (params) {
        for (const [k, v] of Object.entries(params)) {
            s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), v);
        }
    }
    return s;
}

// BCP-47 locale picked up from <html lang="..."> for Intl.* APIs (date
// formatting). Defaults to 'en' if the attribute is missing.
function _locale() {
    const html = document.documentElement;
    return (html && html.getAttribute('lang')) || 'en';
}

// Shallow equality for a task field. Scalars compare by identity; the two
// list-valued fields (tags, depends) compare by their JSON form. Used to
// leave an unchanged field untouched so no reactive effect fires for it.
function _sameValue(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b);
    return false;
}

// Sentinel for cross-project tasks (matches PROJECT_NONE_SENTINEL in app.py).
const PROJECT_NONE = '__none__';

// Family prefix of a project name for the sidebar tree; '' when the name
// has no usable prefix (sentinel, leading separator).
function projectPrefix(name) {
    if (name === PROJECT_NONE) return '';
    return name.split(PROJECT_GROUP_SEP, 1)[0];
}

// Sidebar label of a family child: the name minus "<family><sep>" when it
// starts that way, else the full name (manually grouped projects).
function childLabel(name, family) {
    const rest = name.slice(family.length);
    return name.startsWith(family) && PROJECT_GROUP_SEP.test(rest[0] || '')
        ? rest.slice(1)
        : name;
}

function loadExpandedProjectGroups() {
    try {
        const parsed = JSON.parse(localStorage.getItem(LS_KEY_EXPANDED_PROJECT_GROUPS) || '[]');
        return Array.isArray(parsed) ? parsed.filter(v => typeof v === 'string') : [];
    } catch {
        return [];
    }
}

// Valid phase values (matches PHASE_ORDER / PHASE_VALID in app.py).
// Used to silently drop stale entries from localStorage.
const PHASE_VALUES = ['planned', 'wip', 'review'];

// Valid priority values (matches PRIORITY_ORDER / PRIORITY_VALID in app.py).
const PRIORITY_VALUES = ['critical', 'high', 'normal', 'low'];

// Valid view modes. Sync with DEFAULT_VIEW_ALLOWED in settings.py and the
// `default_view` validator.
const VIEW_MODES = ['list', 'kanban'];

// Open Claude terminals, keyed by task id: taskId -> {ws, term, fit, ro}.
// Kept at module scope (not in Alpine state) so the xterm Terminal instances
// never land inside Alpine's reactive proxy. The run view shows one tab per
// live session; each tab owns its own Terminal + WebSocket here, while the
// server-side PTY sessions persist in the background.
const _claudeTerms = new Map();

// Claude Code's suggested next prompt: after a turn it prints a guess at the
// next reply as dim ("grey") text in its empty input line, and Tab accepts
// it. Not in the transcript -- only on screen -- so it is read off the xterm
// buffer: the last line starting with the prompt mark "\u276f" plus a no-break
// space, every non-blank cell after it dim. A wrapped suggestion continues on
// the lines below up to the box's bottom border. The startup placeholder
// ('Try "..."') is dim too and is skipped. Returns '' when there is none.
const _PROMPT_MARK = '\u276f\u00a0';
function _termSuggestion(term) {
    const buf = term.buffer.active;
    const cell = buf.getNullCell();
    const lineText = (y) => buf.getLine(y)?.translateToString(true) || '';
    // Text of one line from column x on, or null as soon as a cell is not dim
    // (typed input, or not the input box at all).
    const dimText = (y, x) => {
        const line = buf.getLine(y);
        if (!line) return null;
        let out = '';
        for (let i = x; i < line.length; i++) {
            line.getCell(i, cell);
            const ch = cell.getChars();
            if (!ch || ch === ' ') { out += ' '; continue; }
            if (!cell.isDim()) return null;
            out += ch;
        }
        return out.trimEnd();
    };
    const last = buf.length - 1;
    for (let y = last; y >= Math.max(0, last - 20); y--) {
        const text = lineText(y);
        if (!text.startsWith(_PROMPT_MARK)) continue;
        const parts = [dimText(y, _PROMPT_MARK.length)];
        for (let n = y + 1; n <= last && !lineText(n).startsWith('\u2500'); n++) {
            parts.push(dimText(n, 0));
        }
        if (parts.some(p => p === null)) return '';
        const suggestion = parts.map(p => p.trim()).filter(Boolean).join(' ');
        return /^Try "/.test(suggestion) ? '' : suggestion;
    }
    return '';
}

// Board card / list row currently carrying the drop indicator (insertion line
// or dependency hint). Kept out of Alpine state on purpose: the indicator is
// painted straight onto the element, so a dragover -- which fires on every
// mouse move -- touches one node instead of re-running a binding on every
// card. See _markDrop / _clearDrop.
let _dropEl = null;
const DROP_CLASSES = ['drop-before', 'drop-after', 'drop-link'];

// Decode a base64 string (PTY bytes from the server) into a Uint8Array that
// xterm's write() accepts -- avoids UTF-8 corruption when multibyte sequences
// are split across PTY reads.
// Markdown -> sanitised HTML for the report modal. Same pipeline as the
// workspace file viewer (marked renders, DOMPurify sanitises); without either
// library the text is shown escaped rather than trusted.
function escapeHtml(text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// One-line preview of a collapsed prompt/answer: the first non-empty line,
// Markdown markup (headings, list marks, emphasis, code ticks) dropped,
// capped for the header row.
// Step kinds of the conversation's step summary, in display order, and their
// icons (keys match transcript._TOOL_KINDS).
const CONV_KINDS = ['edit', 'read', 'bash', 'search', 'web', 'agent', 'skill', 'ask', 'other'];
const CONV_KIND_ICONS = {
    edit: 'ti-pencil', read: 'ti-file-text', bash: 'ti-terminal-2', search: 'ti-search',
    web: 'ti-world', agent: 'ti-users', skill: 'ti-puzzle', ask: 'ti-help-circle', other: 'ti-tool',
};

// Token counts in the conversation: "950", "373 k", "1,2 M" -- decimals in the
// page's locale. Intl's compact notation does not abbreviate thousands in
// German, so the suffixes are fixed.
const _tokenFmt = new Intl.NumberFormat(document.documentElement.lang || undefined, { maximumFractionDigits: 1 });
function _fmtTokens(n) {
    n = n || 0;
    if (n >= 1e6) return _tokenFmt.format(n / 1e6) + ' M';
    if (n >= 1e3) return _tokenFmt.format(Math.round(n / 1e2) / 10) + ' k';
    return _tokenFmt.format(n);
}
const _pctFmt = new Intl.NumberFormat(document.documentElement.lang || undefined, { style: 'percent' });

// Initial run modes: whatever the viewer picked last time (best-effort).
function _loadRunModes() {
    try {
        const v = JSON.parse(localStorage.getItem(LS_KEY_RUN_MODES) || '{}');
        return v && typeof v === 'object' ? v : {};
    } catch (_e) { return {}; }
}

function _convPreview(text) {
    const line = (text || '').split('\n')
        .map(l => l.replace(/^(#+|[-*>]|\d+\.)\s+/, '').replace(/[*_`]+/g, '').trim())
        .find(Boolean) || '';
    return line.length > 160 ? line.slice(0, 159) + '…' : line;
}

// A link target that names a file on this machine -> its path, else null.
// ``file://`` URLs, ``~/`` paths and absolute paths outside ntasker's own
// routes count; ``/api/…``, ``/static/…`` and the like stay page links.
const _APP_ROUTE = /^\/(api|static|settings|workspace|docs|openapi\.json)(\/|$|\?)/;
function _localFilePath(href) {
    if (!href) return null;
    let path = href;
    if (/^file:\/\//i.test(path)) path = path.replace(/^file:\/\/(localhost)?/i, '');
    else if (!path.startsWith('~/') && (!path.startsWith('/') || path.startsWith('//') || _APP_ROUTE.test(path))) return null;
    try { path = decodeURIComponent(path.split('#')[0]); } catch (_e) { return null; }
    // Only something that looks like a file: the last segment has an extension.
    return /\/[^/]+\.[A-Za-z0-9]{1,8}$/.test(path) ? path : null;
}

function renderMarkdown(text) {
    if (!window.marked) return '<pre>' + escapeHtml(text) + '</pre>';
    const raw = window.marked.parse(text);
    return window.DOMPurify ? window.DOMPurify.sanitize(raw) : escapeHtml(text);
}

// Conversation Markdown: rendered like renderMarkdown, then every code block
// gets a copy button -- and a run button when its code starts with "!",
// Claude Code's prefix for a shell command typed into the session. Inline
// code that starts with "!" gets both too (agents write "type `! gh auth
// login`"). The buttons are added after sanitising, built via the DOM API;
// clicks are handled in convLinkClick (delegated, data-conv-code).
function renderConvMarkdown(text) {
    const html = renderMarkdown(text);
    if (!html.includes('<code')) return html;
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const button = (action, icon, title) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn btn-sm btn-icon conv-code-btn conv-code-${action}`;
        b.dataset.convCode = action;
        b.title = title;
        b.setAttribute('aria-label', title);
        const i = document.createElement('i');
        i.className = `ti ${icon}`;
        b.appendChild(i);
        return b;
    };
    const actions = (code) => {
        const box = document.createElement('span');
        box.className = 'conv-code-actions';
        if (_isShellCommand(code)) box.appendChild(button('run', 'ti-player-play', _i('conv_code_run')));
        box.appendChild(button('copy', 'ti-copy', _i('conv_code_copy')));
        return box;
    };
    tpl.content.querySelectorAll('pre').forEach((pre) => {
        const wrap = document.createElement('div');
        wrap.className = 'conv-code';
        pre.replaceWith(wrap);
        wrap.appendChild(pre);
        wrap.appendChild(actions(pre.textContent));
    });
    tpl.content.querySelectorAll('code').forEach((code) => {
        if (code.closest('pre') || !_isShellCommand(code.textContent)) return;
        const wrap = document.createElement('span');
        wrap.className = 'conv-code conv-code-inline';
        code.replaceWith(wrap);
        wrap.appendChild(code);
        wrap.appendChild(actions(code.textContent));
    });
    return tpl.innerHTML;
}

// Code the run button may send: one line that starts with "!" and has a
// command after it. Multi-line blocks get no run button -- the "!" mode runs
// without a permission prompt, so what runs must be what is plainly shown.
function _isShellCommand(code) {
    return /^!\s*\S[^\n]*$/.test((code || '').trim());
}

// Unified diff -> HTML for the run view's Diff page: one span per line,
// classed by its first character so CSS can colour additions / deletions /
// hunk headers. Escaped, never trusted.
function renderDiff(text) {
    const cls = (line) => {
        if (/^(diff --git|index |--- |\+\+\+ |new file|deleted file|rename |similarity |old mode|new mode|Binary files)/.test(line)) return 'diff-meta';
        if (line.startsWith('@@')) return 'diff-hunk';
        if (line.startsWith('+')) return 'diff-add';
        if (line.startsWith('-')) return 'diff-del';
        return '';
    };
    return String(text).split('\n').map(l => `<span class="${cls(l)}">${escapeHtml(l)}\n</span>`).join('');
}

function _b64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
}

// Overflow ("...") menu of a task row / board card. The menu is positioned
// fixed from the button's rect: the board columns and the task list are
// scroll containers, which would clip an absolutely positioned dropdown.
function actionMenu() {
    return {
        open: false,
        style: '',
        toggle(ev) {
            if (this.open) { this.open = false; return; }
            const r = ev.currentTarget.getBoundingClientRect();
            this.style = `position: fixed; top: ${r.bottom + 2}px; right: ${window.innerWidth - r.right}px; left: auto;`;
            this.open = true;
        },
    };
}

function tracker(serverDefaultView, claudeOpenTerminal = true, defaultAgent = 'claude') {
    // Resolve initial viewMode: localStorage > server-supplied default > 'list'.
    // The server value comes from the `default_view` setting and is injected
    // into the Alpine root in index.html.
    let initialView = localStorage.getItem(LS_KEY_VIEW_MODE);
    if (!VIEW_MODES.includes(initialView)) {
        initialView = VIEW_MODES.includes(serverDefaultView) ? serverDefaultView : 'list';
    }
    // Resolve initial sort mode: localStorage > 'priority' (the default).
    let initialSort = localStorage.getItem(LS_KEY_SORT_MODE);
    if (initialSort !== 'priority' && initialSort !== 'manual') initialSort = 'priority';
    const base = {
        // Sidebar feeds.
        // projects/tags: [{name, open_count}]; phases/priorities: [{value, label, open_count}].
        projects: [],
        tags: [],
        phases: [],
        priorities: [],
        tasks: [],
        tab: 'open',                 // 'open' | 'done' | 'archive' (list view only)
        viewMode: initialView,       // 'list' | 'kanban'
        // Task ordering: 'priority' (default) ranks critical->low; 'manual'
        // honours the drag&drop sort_order. A reorder-drop flips this to
        // 'manual'; the page-action button flips it back to 'priority'.
        sortMode: initialSort,       // 'priority' | 'manual'
        // Done column in kanban defaults to collapsed so the workflow columns
        // get the real estate; user can expand it via the column header.
        doneCollapsed: (localStorage.getItem(LS_KEY_KANBAN_DONE_COLLAPSED) ?? '1') === '1',
        // New-task form: hidden by default so more of the task list stays
        // visible; the page header's "New task" button toggles it
        // (toggleNewTaskForm).
        formOpen: false,
        // Everything but title + description sits behind "More options";
        // folded by default, the user's choice is persisted.
        formMoreOpen: localStorage.getItem(LS_KEY_FORM_MORE_OPEN) === '1',
        // Follow-ups card folded or not; persisted (see toggleFollowupsOpen).
        followupsOpen: localStorage.getItem(LS_KEY_FOLLOWUPS_OPEN) !== '0',
        // The project field is locked while the form was opened from a
        // project's "+" (the project is given); the header toggle unlocks it.
        formProjectLocked: false,
        // Sidebar: hide projects with 0 open tasks by default; this switch
        // (persisted) flips them back into view.
        // Sidebar project search (not persisted -- a reload starts clean).
        projectSearch: '',
        showEmptyProjects: localStorage.getItem(LS_KEY_SHOW_EMPTY_PROJECTS) === '1',
        // Sidebar: project families are folded by default; the ones the user
        // opened stay open across reloads.
        expandedProjectGroups: loadExpandedProjectGroups(),
        // Projects hidden via the row menu. Server-side table, delivered as
        // `hidden` on each /api/projects row and mirrored here; the "Hidden"
        // switch below reveals them, per browser.
        hiddenProjects: [],
        // Manual family overrides {project: family} on top of the prefix
        // rule; '' opts a project out. Server-side setting.
        projectGroups: {},
        showHiddenProjects: localStorage.getItem(LS_KEY_SHOW_HIDDEN_PROJECTS) === '1',
        sidebarWidth: clampSidebarWidth(localStorage.getItem(LS_KEY_SIDEBAR_WIDTH)),
        // Open/folded state per sidebar section (the `sidebar_sections`
        // setting, rendered into the page so nothing flashes on load).
        sectionOpen: window.__sidebarSections || {},
        // Canned prompts for the run view's toolbar (the `quick_prompts` setting).
        quickPrompts: window.__quickPrompts || [],
        // Drag&drop state. ``draggedTaskId`` is captured on dragstart so the
        // drop handler can identify the moving task without parsing dataTransfer
        // (Firefox is picky about reading text/plain mid-drag). ``dragOverColumn``
        // drives the column-highlight CSS class.
        draggedTaskId: null,
        // Sidebar project drag: the dragged name and the family whose row is
        // currently the drop target.
        draggedProject: null,
        dragOverFamily: null,
        dragOverColumn: null,
        // Which band of the hovered target the cursor sits in:
        // 'before' / 'after' insert, 'link' sets a dependency. See _dropZone.
        // The hovered target itself is the DOM node in _dropEl, not state.
        dragZone: 'before',

        // ---- Auto-run task queue ----
        // ``queue`` is the ordered worklist (full task objects, because a queued
        // task may be filtered off the board and the panel still has to render
        // it). ``queueEnabled`` mirrors the server-side ``queue_enabled``
        // setting, so the play/pause state survives a reload and every open tab
        // agrees on it. Reordering inside the panel has its own drag state -- a
        // queued task also sits on the board, so sharing the board's drop
        // marker would light up both at once.
        queue: [],
        queueEnabled: true,
        // True while the "Plan queue" request is in flight -- the planner is a
        // single session, so the button must not fire twice.
        queuePlanning: false,
        // Picking the tasks for the planner: while on, every open task shows
        // a tick box (in place of the done box in the list) and the queue
        // header carries the "Plan n selected" button. Ids of the ticked tasks.
        planMode: false,
        planSelected: [],
        // Lock / dirty reasons per queued task id, from /api/queue ``skipped``
        // ({id: {reason, project, holder}}). Drives the panel's lock badge.
        queueSkipped: {},
        // Waiting lock requests, from /api/queue ``lock_waits`` (grant order).
        // Granted before a queued task starts -- shown cutting into the column.
        queueLockWaits: [],
        queueOverId: null,
        queueZone: 'before',
        // True while a board card hovers the queue panel -- the whole panel
        // is the drop target then (drop = append). See onQueuePanelDragOver.
        queuePanelOver: false,
        // Where the current drag started: 'board' or 'queue'. A queue entry
        // may only be reordered inside the panel, never dropped on the board.
        dragSource: null,
        // Raw body of the last /api/queue response; an unchanged payload skips
        // the state update (same trick as the session poll).
        _queueRaw: null,
        // Run log: one entry per fasttrack run (/api/outcomes), newest first.
        // Acknowledging deletes the entry. Same raw-compare trick as the queue.
        outcomes: [],
        outcomesOpen: false,
        _outcomesRaw: null,
        // Open follow-ups (/api/followups) under the sidebar's project filter,
        // oldest first -- the section between the queue and the task list.
        followups: [],
        // Follow-up decision dialog, opened when a task with open follow-ups is
        // closed on the main screen or from the follow-ups card in its run view:
        // { task, items: [{...followup, pick, fasttrack, queue}] }, null = closed.
        fuDecision: null,
        fuBusy: false,
        // Git worktrees tasks run in (/api/worktrees): open ones, pending
        // decisions first. ``wtDecision`` = the tree in the decision dialog
        // (with its git facts), null when closed.
        worktrees: [],
        worktreesOpen: false,
        _worktreesRaw: null,
        wtDecision: null,
        wtBusy: false,

        // ---- Agent registry (Claude / OpenCode / Pi) ----
        // ntasker is agent-agnostic: each task carries an ``agent`` and the run
        // button shows that agent's icon. ``agents`` is the /api/agents feed --
        // one entry per agent with {key,label,icon,available,assets}.
        // ``defaultAgent`` is the agent a task without an explicit one runs on.
        agents: [],
        defaultAgent: defaultAgent || 'claude',

        // Configured projects base dir (expanded) or ''. Injected server-side;
        // drives the "new project will be created at <path>" notice.
        projectsBase: (typeof window !== 'undefined' && window.__projectsBase) || '',

        // ---- Agent run (interactive terminal session) ----
        // claudeAvailable = at least one agent's CLI is launchable (any run is
        // possible). Per-task runnability is decided by taskRunnable(task).
        // claudeView = task id of the currently ACTIVE run tab (or null when the
        // run view is closed). claudeTabs = [{taskId, taskTitle, status}], one per
        // open session tab; claudeSessions is the set of task ids with a live
        // server-side session (busy spinners). The xterm Terminals + WebSockets
        // live in the module-level _claudeTerms map (out of Alpine's proxy).
        claudeAvailable: false,
        claudeReason: null,
        claudeView: null,
        claudeTabs: [],
        // When false (the `claude_open_terminal` setting), a run button only
        // queues the task and toasts; when true the terminal opens as soon as
        // the queue worker has started the session (see _openWhenLive).
        // Clicking an already-running task still surfaces its terminal.
        claudeOpenTerminal: claudeOpenTerminal !== false,
        claudeSessions: [],
        // Raw body of the last /api/claude/sessions response -- the poll
        // compares against it and skips the state update when nothing moved.
        _sessionsRaw: null,
        _sessionsRestRaw: null,
        _activityRaw: null,
        // Subset of claudeSessions that has gone silent long enough to look
        // blocked on a prompt -- drives the "waiting for input" highlight.
        claudeWaiting: [],
        // Subset of claudeWaiting whose turn is over (an empty prompt, not a
        // dialog) -- they get the next queued reply, "fresh context" ones too.
        claudeIdle: [],
        // Working sessions that take a reply mid-turn (Claude Code hands it to
        // the agent at its next step) -- they get queued replies at once.
        claudeSteerable: [],
        // Task ids worked on by a session ntasker did not start (`/task` in a
        // terminal). No tab, no PTY -- the card is locked until it ends.
        claudeExternal: [],
        // Project of each active session, keyed by task id (string keys, as
        // they arrive from JSON). Feeds the run-view tabs and the same-project
        // busy damping.
        claudeSessionProjects: {},
        // Current title of each active session, keyed by task id (string keys).
        // Keeps the run-view tabs in sync when a task is renamed mid-session.
        claudeSessionTitles: {},

        // ---- New-project modal ----
        // Form state while the dialog is open (null = closed), and the
        // server's base / sub-folders / known groups it offers.
        newProject: null,
        newProjectOptions: { base: null, folders: [], groups: [] },
        newProjectBusy: false,

        // ---- Report modal ----
        // The task whose final report is open, and its rendered HTML.
        reportTask: null,
        reportHtml: '',

        // ---- Terminal session pick-up ----
        // ``pickerRows`` are the conversations running elsewhere right now
        // (/api/claude/sessions/live) -- what the dialog opens on, across all
        // projects. ``pickerPastRows`` are finished ones, folded away behind a
        // toggle and only findable per project
        // (/api/claude/sessions/discovered). ``pickerBusyId`` is the session
        // currently being taken over -- ending and resuming take a moment and
        // must not be triggered twice.
        sessionPicker: false,
        // The `session_discovery` setting, as the live listing reports it:
        // without it nothing reports itself, so the running list stays empty
        // and the dialog says so. Null until that first answer -- the hint
        // must not flash up while the truth is still unknown.
        sessionDiscovery: null,
        pickerRows: [],
        pickerLoading: false,
        pickerBusyId: '',
        pickerPast: false,
        pickerProject: '',
        pickerPastRows: [],
        pickerPastLoading: false,

        // ---- Report pane in the run view ----
        // The active run's task (id, report, report_at), fetched on tab switch
        // and refreshed by the change poll so a report written mid-session
        // shows up. ``runReportOpen`` is the user's toggle; the pane is shown
        // only while the active task actually has a report. Beside the
        // conversation it opens by itself for a new or rewritten report.
        runReportTask: null,
        runReportHtml: '',
        runReportOpen: false,
        runReportWidth: clampRunPaneWidth(localStorage.getItem(LS_KEY_RUN_REPORT_WIDTH)),

        // ---- Conversation pane in the run view ----
        // A run tab shows the conversation (prompt + answer per turn, read from
        // the session transcript) beside the raw terminal ('split', the
        // default), or either one alone. ``runModes`` = task id -> 'chat' |
        // 'split' | 'terminal'. ``conv`` is the active tab's last response
        // ({taskId, supported, available, updated}), ``convTurns`` its turns with
        // rendered HTML, ``convOpen`` the user's collapse toggles keyed
        // "<task>:<turn>:<p|a>" (untoggled blocks follow convIsOpen's default).
        runModes: _loadRunModes(),
        runTermWidth: clampRunPaneWidth(localStorage.getItem(LS_KEY_RUN_TERM_WIDTH)),
        conv: null,
        convTurns: [],
        convOpen: {},
        convReply: '',
        // Claude Code's suggested next prompt per live session ({taskId: text}),
        // read off its terminal (see _termSuggestion); Tab in the empty reply
        // box takes it.
        convSuggestions: {},
        // Files pasted / dropped into the reply box, shown until the reply is
        // sent ({file, url} -- url is an object URL for an image's thumbnail,
        // null for any other file).
        convFiles: [],
        // Entries a plugin attached for the next reply (task context picker:
        // {id, label, icon}); on send, the plugin's convRefsBrief(taskId, refs) text
        // goes along, removeConvRef(i) lets it undo the attach.
        convRefs: [],
        // Replies sent while the agent works, per task ({taskId: [{key, text,
        // files, fresh, sent}]}), shown above the reply box. One goes in each
        // time the turn is over; "Send now" hands one over at once (sent=true
        // until the transcript shows it arrived).
        convQueue: {},
        _convQueueSentAt: {},
        convDragOver: false,
        convUsage: null,
        convContext: null,
        // What stops the session right now ({kind, text, at}: usage limit, not
        // logged in, API unreachable ...) -- the last turn's blocker, or null.
        convBlocker: null,
        // The question each waiting session asks right now ({taskId: {id,
        // questions}}), from the session poll -- reported by the agent's own
        // hook, because the transcript only gets the call once it is answered.
        claudeQuestions: {},
        claudeStartup: {},
        // What has been picked / typed for the open question so far: one
        // picks list (option indexes) and one free text per question, keyed
        // so a new question starts blank.
        convAnswerDraft: { key: null, picks: [], text: [], other: [] },
        // The question just answered from the pane: its card stays hidden
        // until the session's hook has cleared it.
        convAnswered: null,
        // What each live session did last ({taskId: {name, kind, detail} | {text}}),
        // from the session poll -- the status line on a running task's card.
        claudeActivity: {},
        _convTimer: null,

        // ---- Diff view (run page + task card modal) ----
        // ``diff`` is a task's change set from /api/tasks/<id>/diff
        // ({git, files}), ``diffSelected`` the diffKey() of the file whose
        // patch is shown on the right (see _diff.html). Only one host shows it at a time:
        // ``runDiffOpen`` swaps it in for the active run's terminal,
        // ``diffTask`` opens it in a modal from the task card.
        diff: null,
        diffSelected: null,
        diffLoading: false,
        runDiffOpen: false,
        diffTask: null,

        // Multi-value project filter. Empty list = no filter (all tasks).
        // Special value '__none__' = include cross-project tasks (project IS NULL).
        projectFilter: [],

        // Multi-value tag filter (OR-combined). Empty list = no filter.
        tagFilter: [],

        // Type-ahead query that narrows the sidebar tag list (display only --
        // it does not change which tasks are shown).
        tagSearch: '',

        // Multi-value phase filter (OR-combined). Empty list = no filter.
        // Special value '__none__' = include tasks with phase IS NULL.
        phaseFilter: [],

        // Multi-value priority filter (OR-combined). Empty list = no filter.
        // priority is NOT NULL in the schema -- no __none__ sentinel.
        priorityFilter: [],

        filter: {
            search: '',
        },
        form: {
            project: '',
            title: '',
            description: '',
            phase: '',
            priority: 'normal',
            agent: '',         // '' = use the default agent
            model: '',         // '' = the agent's <key>_model setting
            tags: [],          // committed tag list (lowercase strings)
            tagInput: '',      // current text in the tag-input
            depends: [],       // committed dependencies: [{id, title, done}]
            depInput: '',      // current text in the dependency-input
            locks: [],         // extra projects whose dirs the run holds
            lockInput: '',     // current text in the lock-input
            draft: false,      // parked idea: never started by anyone
            fasttrack: false,  // the agent commits + finishes the task itself
            fail_continue: false, // with fasttrack: a failed run leaves the queue
            followupId: null,  // set by "Create task" on a follow-up: saving accepts it
        },
        // Dependency autocomplete suggestions for the currently focused
        // input (form or edit -- only one is open at a time).
        depSuggest: [],
        // Highlighted suggestion index per tag-input ('form' | 'edit'); -1 = none.
        tagHighlight: { form: -1, edit: -1 },
        projectHighlight: { form: -1, edit: -1 },
        lockHighlight: { form: -1, edit: -1 },
        // Chip input of the new-task form a drag currently hovers ('lock' |
        // 'dep' | null); drives the drop-target highlight.
        chipDropOver: null,
        // Caret position among the tag chips per input. -1 = the text input
        // (caret after the last chip); 0..len-1 = a chip has focus and the
        // caret sits to its LEFT. Backspace removes the chip left of the
        // caret, Delete the chip right of it. See the chip-nav helpers below.
        tagCaret: { form: -1, edit: -1 },
        editing: null,               // task object or null
        // Queued task whose edit dialog holds it back from starting (see
        // ``_syncEditHold``), and the timer renewing that hold.
        _editHoldId: null,
        _editHoldTimer: null,
        counts: { open: 0, done: 0, archive: 0, inbox: 0 },
        // The inbox (see ntasker.triage): the topbar field's draft and the
        // rows /api/inbox serves -- notes still being triaged (or failed) and
        // the proposals awaiting the user. Off = no field, no inbox list.
        triageEnabled: !!window.__triageEnabled,
        // `keep_followups` setting: false = an undecided follow-up is deleted.
        keepFollowups: !!window.__keepFollowups,
        // Agent reports on (the `reports` setting); off hides the report buttons.
        reportsEnabled: window.__reportsEnabled !== false,
        inboxText: '',
        inbox: { items: [], tasks: [], summaries: { done: 0, total: 0 } },

        async init() {
            this.$watch('editing', v => this._syncEditHold(v));
            this.restoreProjectFilter();
            this.restoreTagFilter();
            this.restorePhaseFilter();
            this.restorePriorityFilter();
            // Baseline for the live-update poll BEFORE the first fetch: a
            // write that lands while the initial load is in flight (the CLI
            // starting a task the moment the page opens) then differs from
            // the baseline and the first poll refetches. Taken after the
            // fetch, it would be swallowed until the next write.
            await this._pollChanges();
            await Promise.all([
                this.loadProjects(),
                this.loadTags(),
                this.loadPhases(),
                this.loadPriorities(),
                this.loadClaudeStatus(),
                this.loadClaudeSessions(),
                this.loadQueue(),
                this.loadOutcomes(),
                this.loadWorktrees(),
                this.loadInbox(),
            ]);
            // After loading projects/tags, drop stale entries silently.

            this.pruneStaleProjectFilter();
            this.pruneStaleTagFilter();
            // A restored single-project filter prefills the new-task form.
            this.syncFormProjectFromFilter();
            // Phase / priority filters are validated against fixed value lists at restore time.
            await this.loadTasks();
            if (typeof this.pluginInit === 'function') await this.pluginInit();
            // Start the live-update poll last, once the initial state is in
            // place -- it then refetches whenever the token moved since the
            // baseline taken above.
            this.startChangePolling();
            // Hash routing: the run view lives at #/run/<id> so the browser
            // history / Back button work and a run is shareable / reloadable.
            window.addEventListener('hashchange', () => this._applyRoute());
            // Honor a deep-linked / reloaded #/run/<id> once everything is up.
            this._applyRoute();
        },

        // Convenience: just the project names (for <select> in forms).
        // Excludes the __none__ sentinel.
        get projectNames() {
            return this.projects
                .filter(p => p.name !== PROJECT_NONE)
                .map(p => p.name);
        },

        // The single real project currently in the sidebar filter, or null when
        // zero or 2+ are active (the cross-project sentinel never counts).
        get singleFilteredProject() {
            const real = this.projectFilter.filter(n => n !== PROJECT_NONE);
            return real.length === 1 ? real[0] : null;
        },

        // Prefill the new-task form's project from the sidebar filter: exactly
        // one filtered project becomes the default, any other count clears it.
        // Driven by the filter so adding a 2nd project empties the field again.
        syncFormProjectFromFilter() {
            this.form.project = this.singleFilteredProject || '';
        },

        // Projects shown in the sidebar. By default rows with no open tasks are
        // hidden to cut clutter; the "show empty projects" switch reveals them.
        // A project currently in the filter stays visible even when empty, so
        // the user can always un-check it.
        get visibleProjects() {
            // A search looks past the "Empty" switch -- a fresh project has no
            // open tasks yet and is exactly what one searches for. Hidden
            // projects stay hidden; the sentinel row has no name to match.
            const q = this.projectSearch.trim().toLocaleLowerCase();
            if (q) {
                return this.projects.filter(p =>
                    p.name !== PROJECT_NONE &&
                    (this.showHiddenProjects || !this.isProjectHidden(p.name)) &&
                    (p.name.toLocaleLowerCase().includes(q) ||
                     this.projectFamily(p.name).toLocaleLowerCase().includes(q))
                );
            }
            return this.projects.filter(p =>
                p.misc || (
                    (this.showHiddenProjects || !this.isProjectHidden(p.name)) &&
                    (this.showEmptyProjects || p.open_count > 0 || this.projectFilter.includes(p.name))
                )
            );
        },

        // Name of the misc project (the `misc_project` setting), '' when the
        // feature is off. /api/projects flags its row with `misc: true`; the
        // name stays the identity (filter, task.project, cwd) -- only the
        // sidebar label and badge are fixed.
        get miscProject() {
            const p = this.projects.find(p => p.misc);
            return p ? p.name : '';
        },

        isMisc(name) {
            return !!name && name === this.miscProject;
        },

        isProjectHidden(name) {
            return this.hiddenProjects.includes(name);
        },

        persistShowHiddenProjects() {
            localStorage.setItem(LS_KEY_SHOW_HIDDEN_PROJECTS, this.showHiddenProjects ? '1' : '0');
        },

        // Fold / unfold a sidebar section. Stored server-side so every
        // browser agrees; a failed write only costs the memory, not the fold.
        async toggleSection(key) {
            this.sectionOpen[key] = !this.sectionOpen[key];
            try {
                await fetch('/api/settings/sidebar_sections', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ value: JSON.stringify(this.sectionOpen) }),
                });
            } catch (_e) { /* offline -- the fold still applies for this page */ }
        },

        // Hide / unhide a project from the sidebar. A hidden project also
        // leaves the filter, so no invisible row keeps narrowing the list.
        async setProjectHidden(name, hidden) {
            const prev = this.hiddenProjects;
            this.hiddenProjects = hidden
                ? [...prev.filter(n => n !== name), name]
                : prev.filter(n => n !== name);
            if (hidden && this.projectFilter.includes(name)) this.toggleProject(name);
            try {
                const r = await fetch('/api/projects/hidden', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ project: name, hidden }),
                });
                if (!r.ok) throw new Error('save failed');
                await this.loadProjects();
            } catch (_e) {
                this.hiddenProjects = prev;
                this.showToast(_i('update_failed'), 'danger');
            }
        },

        // Wipe a stale project (Claude session dir kept, working dir gone):
        // its session data plus every task of that name. Irreversible, so
        // this is the one place a confirm() is warranted; the prompt names
        // the task count when there is one.
        async deleteProject(p) {
            const msg = p.task_count > 0
                ? _i('confirm_delete_project_tasks', {name: p.name, count: p.task_count})
                : _i('confirm_delete_project', {name: p.name});
            if (!confirm(msg)) return;
            if (this.projectFilter.includes(p.name)) this.toggleProject(p.name);
            const r = await fetch('/api/projects/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ project: p.name }),
            });
            if (!r.ok) {
                this.showToast(_i('delete_failed'), 'danger');
                return;
            }
            // The server stopped their sessions; drop the tabs right away.
            for (const id of (await r.json()).tasks) this._dropTab(id);
            this.showToast(_i('project_deleted'), 'success');
            await this.refreshAll();
        },

        // Sidebar rows as a one-level tree. Projects sharing a name prefix
        // (up to the first "-", "_" or "/") fold under one family once at
        // least two of them are visible; a lone "foo-bar" stays a flat row.
        // If the prefix itself is a project ("thrito") that row heads the
        // family, otherwise the family gets a label-only header. Children
        // carry their name minus the prefix as `label`.
        get projectTree() {
            const families = new Map();
            for (const p of this.visibleProjects) {
                const family = this.projectFamily(p.name);
                if (!families.has(family)) families.set(family, []);
                families.get(family).push(p);
            }
            const rows = [];
            for (const p of this.visibleProjects) {
                const family = this.projectFamily(p.name);
                const members = families.get(family);
                // A family needs two members -- unless someone was put there
                // by hand, then the intent is explicit and one is enough.
                const manual = members.some(m => m.name in this.projectGroups);
                if (!family || (members.length < 2 && !manual)) {
                    rows.push({ name: p.name, project: { ...p, label: p.name }, children: [] });
                    continue;
                }
                if (members[0] !== p) continue;  // emitted with its family
                const root = members.find(m => m.name === family);
                const children = members
                    .filter(m => m !== root)
                    .map(m => ({ ...m, label: childLabel(m.name, family) }));
                rows.push({
                    name: family,
                    project: root ? { ...root, label: root.name } : null,
                    children,
                    // While searching, every family with a hit unfolds.
                    expanded: !!this.projectSearch.trim() || this.expandedProjectGroups.includes(family),
                    // Open tasks across the whole family, shown while folded.
                    total: members.reduce((n, m) => n + m.open_count, 0),
                    // Any child in the filter -- surfaced on the folded header.
                    filtered: children.some(c => this.projectFilter.includes(c.name)),
                });
            }
            return rows;
        },

        // Family a project belongs to: the manual override when set (may be
        // '' = none), else the name prefix. The misc project stands alone.
        projectFamily(name) {
            if (this.isMisc(name)) return '';
            return name in this.projectGroups ? this.projectGroups[name] : projectPrefix(name);
        },

        // Value the "Group..." input opens with: the current family, or empty
        // when the project only stands for itself.
        groupPrefill(name) {
            const family = this.projectFamily(name);
            return family === name ? '' : family;
        },

        // Every family name in use -- feeds the datalist of the "Group..." input.
        get familyNames() {
            const names = new Set(this.projects.map(p => this.projectFamily(p.name)));
            names.delete('');
            return [...names].sort((a, b) => a.localeCompare(b));
        },

        // Put a project into a family by hand. Choosing what the prefix rule
        // would pick anyway drops the override so the map stays minimal.
        setProjectGroup(name, family) {
            return this.updateProjectGroups({ [name]: family });
        },

        // Apply several {project: family} changes in one write.
        async updateProjectGroups(changes) {
            const prev = this.projectGroups;
            const next = { ...prev };
            for (const [name, raw] of Object.entries(changes)) {
                const family = raw.trim();
                const auto = projectPrefix(name);
                if (family === auto || (family === '' && auto === name)) delete next[name];
                else next[name] = family;
            }
            this.projectGroups = next;
            try {
                const r = await fetch('/api/settings/project_groups', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ value: JSON.stringify(next) }),
                });
                if (!r.ok) throw new Error('save failed');
            } catch (_e) {
                this.projectGroups = prev;
                this.showToast(_i('update_failed'), 'danger');
            }
        },

        // Drag a project row onto another row to put it into that row's
        // family. Dropping on a family (head or child) joins it; dropping on
        // a lone project founds a family headed by that project.
        onProjectDragStart(event, name) {
            this.draggedProject = name;
            if (event.dataTransfer) {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', name);
            }
        },

        onProjectDragEnd() {
            this.draggedProject = null;
            this.dragOverFamily = null;
        },

        // Family a drop on this tree row would put the dragged project into,
        // or null when the drop makes no sense (no project drag, own family).
        dropFamilyFor(row) {
            if (this.draggedProject === null || row.name === PROJECT_NONE) return null;
            if (this.isMisc(row.name)) return null;
            if (row.name === this.draggedProject) return null;
            if (this.projectFamily(this.draggedProject) === row.name) return null;
            return row.name;
        },

        onProjectDragOver(event, row) {
            const family = this.dropFamilyFor(row);
            if (family === null) {
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
                this.dragOverFamily = null;
                return;
            }
            if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
            this.dragOverFamily = family;
        },

        onProjectDragLeave(event, row) {
            const related = event.relatedTarget;
            if (!related || !event.currentTarget.contains(related)) {
                if (this.dragOverFamily === row.name) this.dragOverFamily = null;
            }
        },

        onProjectDrop(event, row) {
            const family = this.dropFamilyFor(row);
            const dragged = this.draggedProject;
            this.onProjectDragEnd();
            if (family === null) return;
            const changes = { [dragged]: family };
            // A lone project becomes a head: make sure it counts itself in,
            // even if it had opted out of its own prefix family.
            if (!row.children.length && row.project && this.projectFamily(row.project.name) !== family) {
                changes[row.project.name] = family;
            }
            this.updateProjectGroups(changes);
        },

        toggleProjectGroup(name) {
            const idx = this.expandedProjectGroups.indexOf(name);
            if (idx >= 0) this.expandedProjectGroups.splice(idx, 1);
            else this.expandedProjectGroups.push(name);
            localStorage.setItem(LS_KEY_EXPANDED_PROJECT_GROUPS,
                JSON.stringify(this.expandedProjectGroups));
        },

        // True when at least one project has no open tasks -- gates the switch
        // so it only appears when it would actually do something.
        get hasEmptyProjects() {
            return this.projects.some(p => p.open_count === 0 && !p.misc);
        },

        // Sidebar tag list: narrowed by the type-ahead query and sorted
        // alphabetically (the API's open-count order is overridden here).
        get visibleTags() {
            const q = this.tagSearch.trim().toLowerCase();
            const list = q ? this.tags.filter(t => t.name.includes(q)) : this.tags;
            return [...list].sort((a, b) => a.name.localeCompare(b.name));
        },

        // ---- Project filter ----
        restoreProjectFilter() {
            try {
                const raw = localStorage.getItem(LS_KEY_PROJECT_FILTER);
                if (!raw) return;
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    this.projectFilter = parsed.filter(v => typeof v === 'string');
                }
            } catch {
                this.projectFilter = [];
            }
        },

        persistProjectFilter() {
            localStorage.setItem(LS_KEY_PROJECT_FILTER, JSON.stringify(this.projectFilter));
        },

        persistShowEmptyProjects() {
            localStorage.setItem(LS_KEY_SHOW_EMPTY_PROJECTS, this.showEmptyProjects ? '1' : '0');
        },

        // Splitter drag: pointer capture keeps the move/up events on the
        // handle even when the cursor leaves it; the width is committed to
        // localStorage on release.
        startSidebarResize(ev) {
            const handle = ev.currentTarget;
            const startX = ev.clientX;
            const startWidth = this.sidebarWidth;
            const onMove = (e) => {
                this.sidebarWidth = clampSidebarWidth(startWidth + e.clientX - startX);
            };
            const onUp = () => {
                handle.removeEventListener('pointermove', onMove);
                handle.removeEventListener('pointerup', onUp);
                document.body.classList.remove('tracker-resizing');
                localStorage.setItem(LS_KEY_SIDEBAR_WIDTH, String(this.sidebarWidth));
            };
            handle.setPointerCapture(ev.pointerId);
            handle.addEventListener('pointermove', onMove);
            handle.addEventListener('pointerup', onUp);
            document.body.classList.add('tracker-resizing');
            ev.preventDefault();
        },

        pruneStaleProjectFilter() {
            // Drop project entries that no longer exist as projects.
            const valid = new Set(this.projects.map(p => p.name));
            const before = this.projectFilter.length;
            this.projectFilter = this.projectFilter.filter(v => valid.has(v));
            if (this.projectFilter.length !== before) this.persistProjectFilter();
        },

        // Toggle one project (or the cross-project sentinel) in the filter list.
        toggleProject(name) {
            const idx = this.projectFilter.indexOf(name);
            if (idx >= 0) this.projectFilter.splice(idx, 1);
            else this.projectFilter.push(name);
            this.persistProjectFilter();
            this.syncFormProjectFromFilter();
            this.loadTasks();
            this.loadCounts();
        },

        // Every project name in a family row: the head project (if any)
        // plus its children.
        familyMembers(row) {
            return [row.project, ...row.children].filter(Boolean).map(m => m.name);
        },

        familyChecked(row) {
            return this.familyMembers(row).every(n => this.projectFilter.includes(n));
        },

        familyIndeterminate(row) {
            return !this.familyChecked(row) &&
                this.familyMembers(row).some(n => this.projectFilter.includes(n));
        },

        // Whole-family toggle: clear every member when all are active, else
        // add the missing ones.
        toggleFamily(row) {
            const members = this.familyMembers(row);
            if (this.familyChecked(row)) {
                this.projectFilter = this.projectFilter.filter(n => !members.includes(n));
            } else {
                this.projectFilter.push(...members.filter(n => !this.projectFilter.includes(n)));
            }
            this.persistProjectFilter();
            this.syncFormProjectFromFilter();
            this.loadTasks();
            this.loadCounts();
        },

        // True iff every project (incl. '__none__') is currently active.
        get allProjectsActive() {
            return this.projects.length > 0 &&
                this.projectFilter.length === this.projects.length;
        },

        // Toggle: if all active, clear; else select all (incl. '__none__').
        toggleAllProjects() {
            if (this.allProjectsActive) {
                this.projectFilter = [];
            } else {
                this.projectFilter = this.projects.map(p => p.name);
            }
            this.persistProjectFilter();
            this.syncFormProjectFromFilter();
            this.loadTasks();
            this.loadCounts();
        },

        // ---- Tag filter ----
        restoreTagFilter() {
            try {
                const raw = localStorage.getItem(LS_KEY_TAG_FILTER);
                if (!raw) return;
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    this.tagFilter = parsed.filter(v => typeof v === 'string');
                }
            } catch {
                this.tagFilter = [];
            }
        },

        persistTagFilter() {
            localStorage.setItem(LS_KEY_TAG_FILTER, JSON.stringify(this.tagFilter));
        },

        pruneStaleTagFilter() {
            const valid = new Set(this.tags.map(t => t.name));
            const before = this.tagFilter.length;
            this.tagFilter = this.tagFilter.filter(v => valid.has(v));
            if (this.tagFilter.length !== before) this.persistTagFilter();
        },

        toggleTag(name) {
            const norm = name.toLowerCase();
            const idx = this.tagFilter.indexOf(norm);
            if (idx >= 0) this.tagFilter.splice(idx, 1);
            else this.tagFilter.push(norm);
            this.persistTagFilter();
            this.loadTasks();
            this.loadCounts();
        },

        clearTagFilter() {
            this.tagFilter = [];
            this.persistTagFilter();
            this.loadTasks();
            this.loadCounts();
        },

        // ---- Phase filter ----
        restorePhaseFilter() {
            try {
                const raw = localStorage.getItem(LS_KEY_PHASE_FILTER);
                if (!raw) return;
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    // Drop any value not in the fixed PHASE_VALUES set.
                    this.phaseFilter = parsed.filter(v => PHASE_VALUES.includes(v));
                }
            } catch {
                this.phaseFilter = [];
            }
        },

        persistPhaseFilter() {
            localStorage.setItem(LS_KEY_PHASE_FILTER, JSON.stringify(this.phaseFilter));
        },

        // Multi-value toggle. Same shape as toggleTag/toggleProject.
        togglePhase(value) {
            const idx = this.phaseFilter.indexOf(value);
            if (idx >= 0) this.phaseFilter.splice(idx, 1);
            else this.phaseFilter.push(value);
            this.persistPhaseFilter();
            this.loadTasks();
            this.loadCounts();
        },

        clearPhaseFilter() {
            this.phaseFilter = [];
            this.persistPhaseFilter();
            this.loadTasks();
            this.loadCounts();
        },

        // ---- Priority filter ----
        restorePriorityFilter() {
            try {
                const raw = localStorage.getItem(LS_KEY_PRIORITY_FILTER);
                if (!raw) return;
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    // Drop any value not in the fixed PRIORITY_VALUES set.
                    this.priorityFilter = parsed.filter(v => PRIORITY_VALUES.includes(v));
                }
            } catch {
                this.priorityFilter = [];
            }
        },

        persistPriorityFilter() {
            localStorage.setItem(LS_KEY_PRIORITY_FILTER, JSON.stringify(this.priorityFilter));
        },

        togglePriority(value) {
            const idx = this.priorityFilter.indexOf(value);
            if (idx >= 0) this.priorityFilter.splice(idx, 1);
            else this.priorityFilter.push(value);
            this.persistPriorityFilter();
            this.loadTasks();
            this.loadCounts();
        },

        clearPriorityFilter() {
            this.priorityFilter = [];
            this.persistPriorityFilter();
            this.loadTasks();
            this.loadCounts();
        },

        // ---- Tabs ----
        setTab(tab) {
            this.tab = tab;
            this.loadTasks();
        },

        // ---- Inbox ----
        async loadInbox() {
            if (!this.triageEnabled) return;
            try {
                const r = await fetch('/api/inbox');
                if (!r.ok) return;
                const data = await r.json();
                // Keep the expand state, the ticked projects and a half-typed
                // answer of proposals still listed; a new proposal starts with
                // the model's pick. A re-triaged one (new triage) does too.
                const prev = new Map(this.inbox.tasks.map(t => [t.id, t]));
                data.tasks.forEach(t => {
                    const old = prev.get(t.id);
                    const same = old && JSON.stringify(old.triage) === JSON.stringify(t.triage);
                    t._expanded = old ? old._expanded : false;
                    t._picked = same ? old._picked : (t.project ? [t.project] : []);
                    t._answer = old ? old._answer : '';
                });
                this.inbox = data;

            } catch (_e) { /* server momentarily unreachable */ }
        },

        // Inbox rows that are notes of their own; a follow-up on a proposal
        // (``task_id`` set) shows on that proposal's card instead.
        get inboxNotes() {
            return this.inbox.items.filter(i => !i.task_id);
        },

        // The pending or failed re-triage of ``task`` (see refineProposal), if any.
        followUp(task) {
            return this.inbox.items.find(i => i.task_id === task.id) || null;
        },

        // Project summaries still being generated in the background (see
        // ntasker.triage.summary_worker). Null once the catalog is complete --
        // the Inbox list then shows nothing about it.
        summaryProgress() {
            const s = this.inbox.summaries;
            return s && s.total > s.done ? s : null;
        },

        async sendInbox() {
            const text = this.inboxText.trim();
            if (!text) return;
            const r = await fetch('/api/inbox', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text, source: 'ui' }),
            });
            if (!r.ok) {
                this.showToast(await this._errorDetail(r, 'inbox_send_failed'), 'danger');
                return;
            }
            this.inboxText = '';
            await this.refreshAll();
        },

        // The projects a proposal card offers: the model's candidates (best
        // first), with its chosen project always among them.
        proposalChoices(task) {
            const info = task.triage || {};
            const out = [];
            const add = (project, reason) => {
                if (!project || out.some(c => c.project === project)) return;
                out.push({ project, reason: reason || '' });
            };
            add(task.project, null);
            for (const c of info.candidates || []) add(c.project, c.reason);
            return out;
        },

        togglePick(task, project) {
            task._picked = task._picked.includes(project)
                ? task._picked.filter(p => p !== project)
                : [...task._picked, project];
        },

        // Accept with the ticked projects in candidate order: the first is
        // the task's project, the rest its directory locks; none = cross-project.
        // With ``run``, the accepted task goes straight into its project's
        // queue lane -- the inbox equivalent of "Create + Run".
        // A typed but unsent answer goes through the triage first: the worker
        // accepts afterwards unless a question is still open (see refineProposal).
        async acceptProposal(task, run = false) {
            const picked = this.proposalChoices(task)
                .map(c => c.project)
                .filter(p => (task._picked || []).includes(p));
            const body = picked.length ? { project: picked[0], locks: picked.slice(1) } : { project: null };
            if ((task._answer || '').trim()) {
                // Picks left at the model's choice follow the re-triage.
                const untouched = picked.length === 1 && picked[0] === task.project;
                await this.refineProposal(task, { accept: untouched ? {} : body, run });
                return;
            }
            const r = await fetch(`/api/tasks/${task.id}/accept`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!r.ok) {
                this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
                return;
            }
            const accepted = await r.json();
            await this.refreshAll();
            if (run && this.taskRunnable(accepted)) this.runNext(accepted);
        },

        // Answer the triage's question / correct the proposal: the triage
        // runs again over the note plus this text and rewrites the card.
        // ``extra`` = ``{accept, run}`` from acceptProposal.
        async refineProposal(task, extra = {}) {
            const text = (task._answer || '').trim();
            if (!text) return;
            const r = await fetch(`/api/tasks/${task.id}/refine`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text, ...extra }),
            });
            if (!r.ok) {
                this.showToast(await this._errorDetail(r, 'inbox_send_failed'), 'danger');
                return;
            }
            task._answer = '';
            await this.loadInbox();
        },

        // No confirmation: the raw note survives in its inbox row.
        async discardProposal(task) {
            const r = await fetch(`/api/tasks/${task.id}`, { method: 'DELETE' });
            if (!r.ok) {
                this.showToast(_i('delete_failed'), 'danger');
                return;
            }
            await this.refreshAll();
        },

        async retryInbox(item) {
            const r = await fetch(`/api/inbox/${item.id}/retry`, { method: 'POST' });
            if (!r.ok) this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
            await this.loadInbox();
        },

        async deleteInbox(item) {
            const r = await fetch(`/api/inbox/${item.id}`, { method: 'DELETE' });
            if (!r.ok) this.showToast(_i('delete_failed'), 'danger');
            await this.refreshAll();
        },

        // The paragraph the triage sees for a project (project row menu).
        async setProjectSummary(name, text) {
            const r = await fetch('/api/projects/summary', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ project: name, summary: text }),
            });
            if (!r.ok) {
                this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
                return;
            }
            await this.loadProjects();
        },

        // Resolves to the new summary, or null when generation failed.
        async regenerateSummary(name) {
            const r = await fetch('/api/projects/summary/regenerate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ project: name }),
            });
            if (!r.ok) {
                this.showToast(await this._errorDetail(r, 'summary_failed'), 'danger');
                return null;
            }
            const data = await r.json();
            await this.loadProjects();
            return data.summary;
        },

        // ---- View mode (list / kanban) ----
        async setViewMode(mode) {
            if (!VIEW_MODES.includes(mode)) return;
            if (this.viewMode === mode) return;
            localStorage.setItem(LS_KEY_VIEW_MODE, mode);
            // Switching views changes what we need to load: list-view honors
            // the status tab, kanban shows open + done together. Fetch first
            // and flip the view in the same tick as the task swap -- flipping
            // early would build the new view from the old task set and then
            // rebuild it once the fetch lands (two full renders instead of one).
            const rows = await this._fetchTasks(mode);
            this.viewMode = mode;
            this.tasks = this._mergeTasks(rows);
            await this.loadCounts();
        },

        toggleDoneCollapsed() {
            this.doneCollapsed = !this.doneCollapsed;
            localStorage.setItem(LS_KEY_KANBAN_DONE_COLLAPSED, this.doneCollapsed ? '1' : '0');
        },

        // ---- Sort mode (priority / manual) ----
        setSortMode(mode) {
            if (mode !== 'priority' && mode !== 'manual') return;
            if (this.sortMode === mode) return;
            this.sortMode = mode;
            localStorage.setItem(LS_KEY_SORT_MODE, mode);
            this.loadTasks();
        },

        // New-task accordion toggle. On expand, move focus into the Title
        // field -- the first and only required one. The focus is deferred via
        // $nextTick *and* rAF: at $nextTick the x-show'd form body is still
        // display:none (focus() on a hidden element is a no-op), so we wait
        // one frame for it to paint.
        toggleNewTaskForm() {
            this.formOpen = !this.formOpen;
            this.formProjectLocked = false;
            if (!this.formOpen) this.form.followupId = null;
            if (this.formOpen) {
                this.$nextTick(() => requestAnimationFrame(
                    () => this.$refs.titleInput?.focus()));
            }
        },

        // Clears the new-task form back to its defaults; the project stays
        // selected for rapid same-project entry.
        resetNewTaskForm() {
            this.form.title = '';
            this.form.description = '';
            this.form.phase = '';
            this.form.priority = 'normal';
            this.form.agent = '';
            this.form.model = '';
            this.form.tags = [];
            this.form.tagInput = '';
            this.form.depends = [];
            this.form.depInput = '';
            this.form.locks = [];
            this.form.lockInput = '';
            this.form.draft = false;
            this.form.fasttrack = false;
            this.form.fail_continue = false;
            this.form.followupId = null;
            if (typeof this.pluginResetForm === 'function') this.pluginResetForm();
        },

        // Bottom "Cancel" of the new-task form: discards the entry and closes
        // the form. Opened from a follow-up, it rejects that follow-up too.
        async cancelNewTask() {
            const followupId = this.form.followupId;
            if (followupId) {
                await this.rejectFollowup({ id: followupId });
                if (this.form.followupId) return;  // reject failed, toast shown
            }
            this.resetNewTaskForm();
            if (this.formOpen) this.toggleNewTaskForm();
        },

        toggleFormMore() {
            this.formMoreOpen = !this.formMoreOpen;
            localStorage.setItem(LS_KEY_FORM_MORE_OPEN, this.formMoreOpen ? '1' : '0');
        },

        // How many of the foldable options differ from their default -- the
        // badge on the folded "More options" toggle, so nothing applies unseen.
        formOptionsSet() {
            const f = this.form;
            return [
                f.project.trim(), f.phase && f.phase !== 'planned', f.priority !== 'normal',
                f.agent, f.model.trim(), f.tags.length, f.depends.length, f.locks.length,
                f.draft, f.fasttrack,
            ].filter(Boolean).length;
        },

        // Sidebar "+" on a project row: open the new-task form pre-filled with
        // that project and drop the caret straight into the Title field. Leaves
        // the run view first (the form lives on the board) so the focus lands.
        newTaskForProject(name) {
            this.form.project = name;
            this.formProjectLocked = true;
            this.formOpen = true;
            this.formMoreOpen = true;  // the given project must be visible
            if (this.claudeView !== null) location.hash = '#/';
            this.$nextTick(() => {
                const el = this.$refs.titleInput;
                if (!el) return;
                el.focus();
                el.scrollIntoView({ block: 'nearest' });
            });
        },

        // Row menu -> "Board": show only this project's tasks as a kanban
        // (planned / wip / review / done). Narrows the project filter to the
        // one project, drops any phase filter so all four columns are
        // populated, and leaves the run view if one is open.
        showProjectBoard(name) {
            this.projectFilter = [name];
            this.phaseFilter = [];
            this.persistProjectFilter();
            this.persistPhaseFilter();
            this.syncFormProjectFromFilter();
            if (this.claudeView !== null) location.hash = '#/';
            if (this.viewMode !== 'kanban') {
                this.setViewMode('kanban');   // reloads tasks
            } else {
                this.loadTasks();
            }
        },

        // Sidebar agent logo on a project row: "I need an agent in this project
        // *now*". The server creates a placeholder task (straight to wip) and
        // appends it to the queue as a quick run -- the worker starts
        // it with a blank prompt. The terminal always opens: the whole point is
        // to type into it right away, so the background-start setting does not
        // apply here.
        //
        // With a ``prompt`` (the row menu's quick-task input) the server makes
        // the prompt the task and seeds the session with it, so there is nothing
        // to type -- the terminal then opens per the background-start setting,
        // like any other run button.
        async quickRunForProject(name, prompt = '') {
            const r = await fetch('/api/projects/quick-run', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ project: name, prompt: prompt.trim() || null }),
            });
            if (!r.ok) {
                this.showToast(await this._errorDetail(r, 'create_failed'), 'danger');
                return;
            }
            const created = await r.json();
            await this.refreshAll();
            if (!prompt.trim() || this.claudeOpenTerminal) this._openWhenLive(created.id);
        },

        // Static column definitions for the kanban board. ``key`` is either
        // a phase value or the literal 'done'. Labels resolve at render time
        // via $i18n. Icons use only glyphs known to be in the vendored
        // tabler-icons subset (see comments in index.html).
        get kanbanColumns() {
            return [
                {key: 'planned', label: _i('phase_planned'),    icon: 'ti-clock'},
                {key: 'wip',     label: _i('phase_wip'),        icon: 'ti-progress'},
                {key: 'review',  label: _i('phase_review'),     icon: 'ti-eye'},
                {key: 'done',    label: _i('kanban_col_done'),  icon: 'ti-check'},
            ];
        },

        // Group ``tasks`` by kanban column key. Done-column = status==='done';
        // phase columns only get status==='open' tasks (a done task in phase
        // 'wip' belongs in Done, not in WIP).
        kanbanTasksFor(colKey) {
            if (colKey === 'done') {
                return this.tasks.filter(t => t.status === 'done');
            }
            return this.tasks.filter(t => t.status === 'open' && t.phase === colKey);
        },

        // Cards actually rendered in a column. The Done column is collapsed by
        // default and holds every done task ever -- rendering those cards into
        // a hidden column costs thousands of DOM nodes and re-renders for
        // nothing, so a collapsed Done renders empty. The header badge keeps
        // using kanbanTasksFor() and still shows the real count.
        kanbanColumnTasks(colKey) {
            if (this.viewMode !== 'kanban') return [];
            if (colKey === 'done' && this.doneCollapsed) return [];
            return this.kanbanTasksFor(colKey);
        },

        // Rows rendered by the list view. Both views live in the same document
        // and are toggled with x-show, so without this gate the inactive one
        // keeps a full set of rows in the DOM (and re-renders them on every
        // refresh) while the user looks at the other.
        get listTasks() {
            return this.viewMode === 'list' ? this.tasks : [];
        },

        // ---- Drag & Drop (kanban) ----
        onCardDragStart(event, task, source = 'board') {
            this.draggedTaskId = task.id;
            this.dragSource = source;
            // dataTransfer.setData is required for Firefox to even initiate
            // the drag; the value itself is unused (we keep the id in state).
            // ``linkMove`` because a card drop is either a reorder ('move') or
            // a dependency ('link'): a dropEffect outside effectAllowed is
            // silently reset to 'none' by the browser, which suppresses the
            // drop event entirely -- the dependency drop looked armed (our own
            // hint is painted by us) but never fired.
            try {
                event.dataTransfer.setData('text/plain', String(task.id));
                event.dataTransfer.effectAllowed = 'linkMove';
            } catch {
                // Some embed contexts deny dataTransfer access; ignore.
            }
        },

        onCardDragEnd() {
            this.draggedTaskId = null;
            this.dragSource = null;
            this.dragOverColumn = null;
            this._clearDrop();
            this.queueOverId = null;
            this.queuePanelOver = false;
            // A change detected mid-drag was deferred (re-rendering would abort
            // the drag); apply it now that the drag is over.
            if (this._liveRefreshPending) {
                this._liveRefreshPending = false;
                this.refreshAll();
            }
        },

        // ---- Drag & Drop: intra-group reordering (kanban column + list) ----
        // Manual order lives in each task's fractional ``sort_order`` (rows are
        // served ``sort_order DESC`` -- larger = nearer the top). Dropping a
        // task between two neighbours stores the average of their values, so a
        // single PATCH rewrites only the moved row. ``colKey`` is the kanban
        // column key, or ``null`` in the flat list view.

        // The visible group for a drop target, in display order, minus the
        // task being dragged (it is leaving its old slot).
        _dropGroup(colKey, excludeId) {
            const base = colKey == null ? this.tasks : this.kanbanTasksFor(colKey);
            return base.filter(t => t.id !== excludeId);
        },

        // Fractional ``sort_order`` that lands the dragged task at ``index``
        // within ``group`` (display order, sort_order DESC, dragged removed).
        _sortOrderForInsert(group, index) {
            const above = index > 0 ? group[index - 1].sort_order : null;        // larger
            const below = index < group.length ? group[index].sort_order : null; // smaller
            if (above === null && below === null) return 0;   // empty group
            if (above === null) return below + 1;             // top
            if (below === null) return above - 1;             // bottom
            return (above + below) / 2;                       // between neighbours
        },

        // Which band of a drop target the cursor is over. The outer bands keep
        // the existing meaning (insert before / after); the middle one sets a
        // dependency. The middle is deliberately the *small* band: reordering
        // is the everyday gesture and must stay easy to hit, while linking two
        // tasks is rare and deserves a deliberate aim. It still gets a 10px
        // floor so it stays reachable on a 2rem queue row, and a 28px ceiling
        // so it never dominates a tall kanban card.
        _dropZone(event) {
            const rect = event.currentTarget.getBoundingClientRect();
            const middle = Math.min(28, Math.max(10, rect.height * 0.2));
            const edge = (rect.height - middle) / 2;
            const y = event.clientY - rect.top;
            if (y < edge) return 'before';
            if (y > rect.height - edge) return 'after';
            return 'link';
        },

        // Paint the drop indicator onto ``el`` (a card or list row) and drop
        // it from whichever element carried it before.
        _markDrop(el, zone, target) {
            if (_dropEl !== el) this._clearDrop();
            for (const c of DROP_CLASSES) el.classList.toggle(c, c === 'drop-' + zone);
            if (zone === 'link') el.dataset.dropLink = this.linkHint(target);
            else delete el.dataset.dropLink;
            _dropEl = el;
        },

        _clearDrop() {
            if (!_dropEl) return;
            _dropEl.classList.remove(...DROP_CLASSES);
            delete _dropEl.dataset.dropLink;
            _dropEl = null;
        },

        // Whether "dragged depends on target" is a move we can offer. Self and
        // an already-recorded dependency are answerable from local state; a
        // cycle is not (the board holds only the filtered task set), so that
        // one is left to the server -- see setDependency.
        _canLink(draggedId, target) {
            if (draggedId == null || draggedId === target.id) return false;
            const dragged = this.tasks.find(t => t.id === draggedId)
                         || this.queue.find(t => t.id === draggedId);
            if (!dragged) return false;
            return !(dragged.depends || []).some(d => d.id === target.id);
        },

        // Label shown on the target mid-drag, so the direction of the gesture
        // never has to be remembered.
        linkHint(target) {
            return _i('dep_drop_hint', { a: this.draggedTaskId, b: target.id });
        },

        onCardDragOver(event, task, colKey) {
            if (this.draggedTaskId == null) return;
            if (this.dragSource === 'queue') {   // queue entries stay in the panel
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
                return;
            }
            // Hovering the dragged card itself: no insertion line, but keep the
            // column highlighted and the drop allowed (a no-op drop is fine).
            if (this.draggedTaskId === task.id) {
                this._clearDrop();
                if (colKey != null) this.dragOverColumn = colKey;
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
                return;
            }
            const zone = this._dropZone(event);
            if (zone === 'link') {
                // A link never changes phase, so the blocked-task guard below
                // does not apply -- and the column highlight would be a lie.
                if (!this._canLink(this.draggedTaskId, task)) {
                    if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
                    this._clearDrop();
                    return;
                }
                this.dragOverColumn = null;
            } else if (colKey != null) {
                // Kanban: a blocked task may not advance into Review/Done.
                const dragged = this.tasks.find(t => t.id === this.draggedTaskId);
                if (dragged && !this.canDropOn(dragged, colKey)) {
                    if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
                    this._clearDrop();
                    this.dragOverColumn = null;
                    return;
                }
                this.dragOverColumn = colKey;
            }
            this.dragZone = zone;
            this._markDrop(event.currentTarget, zone, task);
            // 'link' makes the browser swap in its own link cursor, which is
            // half the reason the gesture reads as different at all.
            if (event.dataTransfer) event.dataTransfer.dropEffect = zone === 'link' ? 'link' : 'move';
        },

        async onCardDrop(event, task, colKey) {
            const id = this.draggedTaskId;
            const zone = this.dragZone;
            const fromQueue = this.dragSource === 'queue';
            this._clearDrop();
            this.dragOverColumn = null;
            this.draggedTaskId = null;
            if (id == null || id === task.id || fromQueue) return; // itself / queue entry
            if (zone === 'link') {
                await this.setDependency(id, task);
                return;
            }
            const group = this._dropGroup(colKey, id);
            let idx = group.findIndex(t => t.id === task.id);
            if (idx < 0) idx = group.length;
            else if (zone === 'after') idx += 1;
            await this._applyDrop(id, colKey, group, idx);
        },

        // Record "task depends on target", the drop-on-the-middle gesture.
        // ``PATCH /api/tasks/{id}`` replaces the whole dependency set and runs
        // validate_deps, so it is both the write and the only cycle check that
        // can see the full graph -- a 400 comes back as a toast naming the
        // offending id. Success offers an Undo instead of asking first (a
        // confirmation on a gesture this cheap would just train dismissal).
        async setDependency(taskId, target) {
            const task = this.tasks.find(t => t.id === taskId)
                      || this.queue.find(t => t.id === taskId);
            if (!task) return;
            const prev = (task.depends || []).map(d => d.id);
            if (prev.includes(target.id)) return;
            const r = await this.patch(taskId, { depends: [...prev, target.id] }, true);
            if (!r || !r.ok) {
                // The server names the offending task ("...via task #2"), which
                // is the only part of a rejected drop worth reading.
                this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
                return;
            }
            await this.refreshAll();
            this.showToast(
                _i('dep_added', { a: taskId, b: target.id }), 'success',
                { label: _i('undo'), run: () => this._restoreDeps(taskId, prev) },
            );
        },

        async _restoreDeps(taskId, depIds) {
            const r = await this.patch(taskId, { depends: depIds });
            if (r && r.ok) await this.refreshAll();
        },

        // Shared drop committer: builds the PATCH body (sort_order, plus the
        // phase/status flip when a kanban drop crosses columns) and reloads.
        async _applyDrop(id, colKey, group, insertIndex) {
            const task = this.tasks.find(t => t.id === id);
            if (!task) return;
            const body = {};
            let crossColumn = false;   // does the drop change phase/status?
            if (colKey != null) {
                if (!this.canDropOn(task, colKey)) {
                    this.showToast(_i('blocked_hint'), 'danger');
                    return;
                }
                if (colKey === 'done') {
                    if (task.status !== 'done') { body.status = 'done'; crossColumn = true; }
                } else {
                    if (task.status === 'done') { body.status = 'open'; crossColumn = true; }
                    if (task.phase !== colKey) { body.phase = colKey; crossColumn = true; }
                }
            }
            const idx = Math.max(0, Math.min(insertIndex, group.length));

            // Pure reorder (no column change) while priority-sorted: the
            // displayed order is priority-ranked, so a single fractional
            // sort_order insert would land the card unpredictably in manual
            // mode. Instead snapshot the whole displayed group with the task
            // moved into its slot, persist it as the manual order, and switch
            // to manual mode so the move becomes visible.
            if (!crossColumn && this.sortMode === 'priority') {
                const ordered = group.slice();     // group already excludes `task`
                ordered.splice(idx, 0, task);
                const ok = await this._reorderTasks(ordered.map(t => t.id));
                if (ok) {
                    this.sortMode = 'manual';
                    localStorage.setItem(LS_KEY_SORT_MODE, 'manual');
                    await this.refreshAll();
                }
                return;
            }

            // Manual mode: efficient single-row fractional insert. In priority
            // mode a cross-column move only needs the phase/status flip --
            // position within the target column stays priority-determined.
            if (this.sortMode === 'manual') {
                const newOrder = this._sortOrderForInsert(group, idx);
                if (task.sort_order !== newOrder) body.sort_order = newOrder;
            }
            if (Object.keys(body).length === 0) return; // no actual move
            const r = await this.patch(id, body);
            if (r && r.ok) await this.refreshAll();
        },

        // Persist an explicit manual order (ids top-to-bottom) via the bulk
        // reorder endpoint. Returns true on success.
        async _reorderTasks(ids) {
            const r = await fetch('/api/tasks/reorder', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids }),
            });
            if (!r.ok) this.showToast(_i('update_failed'), 'danger');
            return r.ok;
        },

        // A blocked task (open dependencies) must not advance to Review or Done.
        canDropOn(task, colKey) {
            if ((colKey === 'review' || colKey === 'done') && this.isBlocked(task)) {
                return false;
            }
            return true;
        },

        onColumnDragOver(event, colKey) {
            if (this.dragSource === 'queue') {   // queue entries stay in the panel
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
                this.dragOverColumn = null;
                return;
            }
            const task = this.draggedTaskId != null
                ? this.tasks.find(t => t.id === this.draggedTaskId)
                : null;
            // Reject the drop visually (no-drop cursor + no highlight) when a
            // blocked task is dragged onto Review/Done.
            if (task && !this.canDropOn(task, colKey)) {
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
                this.dragOverColumn = null;
                return;
            }
            // Required to allow the drop event to fire.
            if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
            this.dragOverColumn = colKey;
            // Over the column's empty area (between/below cards) -- no specific
            // insertion line. Card-level dragover sets this again when hovered.
            this._clearDrop();
        },

        onColumnDragLeave(event, colKey) {
            // dragleave fires when crossing into a child too -- only clear
            // the highlight if we left the column for real.
            const related = event.relatedTarget;
            if (!related || !event.currentTarget.contains(related)) {
                if (this.dragOverColumn === colKey) this.dragOverColumn = null;
            }
        },

        async onColumnDrop(event, colKey) {
            const id = this.draggedTaskId;
            const fromQueue = this.dragSource === 'queue';
            this.dragOverColumn = null;
            this._clearDrop();
            this.draggedTaskId = null;
            if (id == null || fromQueue) return;
            const task = this.tasks.find(t => t.id === id);
            if (!task) return;
            // Safety net behind onColumnDragOver: a blocked task can't move to
            // Review/Done. The drop event can still fire in some browsers, so
            // re-check here and explain via a toast.
            if (!this.canDropOn(task, colKey)) {
                this.showToast(_i('blocked_hint'), 'danger');
                return;
            }
            // Compute the patch: cross-column move = phase change (and
            // status flip when crossing Done<->open columns).
            const body = {};
            if (colKey === 'done') {
                if (task.status !== 'done') body.status = 'done';
                // Keep the task's current phase so re-opening lands it back
                // in its previous workflow column instead of "Planned".
            } else {
                if (task.status === 'done') body.status = 'open';
                if (task.phase !== colKey) body.phase = colKey;
            }
            if (Object.keys(body).length === 0) return; // dropped on same column
            const r = await this.patch(id, body);
            if (r && r.ok) await this.refreshAll();
        },

        // ---- Auto-run task queue ----
        // The server owns the queue (a ``queue_order`` per task) and works it
        // through on its own; the browser only shows it and edits the order.
        // Every edit -- add, reorder, remove -- is one PUT of the full ordered
        // list, so there is no partial state to reconcile.

        async loadQueue() {
            try {
                const r = await fetch('/api/queue');
                if (!r.ok) return;
                const raw = await r.text();
                if (raw === this._queueRaw) return;   // nothing moved -- don't re-render
                this._queueRaw = raw;
                this._applyQueue(JSON.parse(raw));
            } catch (_e) { /* leave the last known queue */ }
        },

        async loadOutcomes() {
            try {
                const r = await fetch('/api/outcomes');
                if (!r.ok) return;
                const raw = await r.text();
                if (raw === this._outcomesRaw) return;
                this._outcomesRaw = raw;
                this.outcomes = JSON.parse(raw);
            } catch (_e) { /* leave the last known list */ }
        },

        async loadWorktrees() {
            try {
                const r = await fetch('/api/worktrees');
                if (!r.ok) return;
                const raw = await r.text();
                if (raw === this._worktreesRaw) return;
                this._worktreesRaw = raw;
                this.worktrees = JSON.parse(raw);
            } catch (_e) { /* leave the last known list */ }
        },

        worktreesPending() {
            return this.worktrees.filter(w => w.pending).length;
        },

        treeOf(task) {
            return task.worktree_id ? this.worktrees.find(w => w.id === task.worktree_id) || null : null;
        },

        // Open trees of the task's project it could join.
        joinableTrees(task) {
            return this.worktrees.filter(w => w.project === task.project
                && (w.state === 'active' || w.state === 'kept') && w.id !== task.worktree_id);
        },

        treeTasksLine(w) {
            return w.tasks.map(t => `#${t.id}`).join(', ');
        },

        async newWorktree(task) {
            const r = await fetch(`/api/tasks/${task.id}/worktree`, { method: 'POST' });
            if (!r.ok) this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
            await this.refreshAll();
        },

        // ``wtId`` null = leave the tree (the task runs in the project dir again).
        async setWorktree(task, wtId) {
            const r = await this.patch(task.id, { worktree_id: wtId }, true);
            if (!r.ok) this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
            await this.refreshAll();
        },

        // After a task was closed here: first decide its open follow-ups, then
        // -- if that left its tree waiting for a decision -- the tree. A task
        // closed elsewhere (CLI, fasttrack) only lands both in their lists --
        // no surprise pop-ups. Closed in its own run view, the follow-ups card
        // there already offers the decision, so only the tree is asked.
        _afterDone(id) {
            const task = this.tasks.find(t => t.id === id);
            if (!task) return;
            if (this.claudeView !== id && this.openFollowups(task).length) {
                this.openFollowupDecision(task, true);
                return;
            }
            this._askTree(task);
        },

        async _askTree(task) {
            if (!task.worktree_id) return;
            const r = await fetch(`/api/worktrees/${task.worktree_id}`);
            if (!r.ok) return;
            const w = await r.json();
            if (w.pending) this.wtDecision = w;
        },

        async openWorktreeDecision(wtId) {
            const r = await fetch(`/api/worktrees/${wtId}`);
            if (r.ok) this.wtDecision = await r.json();
        },

        // The end decision: merge / keep / discard. Discard is deferred on the
        // server and offers Undo for that window -- no "are you sure".
        async decideWorktree(action) {
            const w = this.wtDecision;
            if (!w || this.wtBusy) return;
            this.wtBusy = true;
            try {
                const r = await fetch(`/api/worktrees/${w.id}/${action}`, { method: 'POST' });
                if (!r.ok) {
                    this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
                    return;
                }
                const d = await r.json();
                this.wtDecision = null;
                if (d.state === 'merging') {
                    this.showToast(_i('wt_merge_queued', { branch: w.branch, id: d.task_id }), 'info');
                } else if (d.state === 'discarding') {
                    this.showToast(_i('wt_discarding', { branch: w.branch }), 'info', {
                        label: _i('undo'), ms: d.delay * 1000, run: () => this.undoDiscard(w.id),
                    });
                } else {
                    this.showToast(_i(d.state === 'merged' ? 'wt_merged' : 'wt_kept', { branch: w.branch }));
                }
            } finally {
                this.wtBusy = false;
                await this.refreshAll();
            }
        },

        async undoDiscard(wtId) {
            const r = await fetch(`/api/worktrees/${wtId}/undo`, { method: 'POST' });
            if (!r.ok) this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
            await this.refreshAll();
        },

        // Acknowledge = delete. No confirmation: the entry is a notification,
        // the report itself stays on the task.
        async ackOutcome(id) {
            const r = await fetch(`/api/outcomes/${id}`, { method: 'DELETE' });
            if (r.ok || r.status === 404) {
                this.outcomes = this.outcomes.filter(o => o.id !== id);
                this._outcomesRaw = null;
            }
        },

        outcomeIcon(status) {
            if (status === 'ok') return 'ti-circle-check text-success';
            if (status === 'failed') return 'ti-circle-x text-danger';
            if (status === 'limit') return 'ti-hourglass-high text-orange';
            return 'ti-alert-triangle text-warning';
        },

        // "a.py, b.py, +3" -- the full list sits in the element's title.
        filesLine(files) {
            const head = files.slice(0, 5).join(', ');
            return files.length > 5 ? `${head}, +${files.length - 5}` : head;
        },

        // Take a /api/queue payload into state.
        _applyQueue(d) {
            this.queue = d.items || [];
            this.queueEnabled = !!d.enabled;
            this.queueSkipped = d.skipped || {};
            this.queueLockWaits = d.lock_waits || [];
        },

        // Persist the queue exactly as it is on screen. Applied optimistically
        // so a drop lands without a round-trip, then reconciled with what the
        // server actually kept (it drops closed / archived / missing tasks).
        async _saveQueue(items) {
            this.queue = items;
            try {
                const r = await fetch('/api/queue', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ids: items.map(t => t.id) }),
                });
                if (!r.ok) throw new Error('save failed');
                this._queueRaw = null;   // force the next poll to re-read
                this._applyQueue(await r.json());
            } catch (_e) {
                this.showToast(_i('update_failed'), 'danger');
                this._queueRaw = null;
                await this.loadQueue();
            }
        },

        // Flip the queue's play/pause switch. Lives in the settings store, not
        // localStorage, so the server-side worker reads the same value.
        async toggleQueue() {
            const next = !this.queueEnabled;
            this.queueEnabled = next;
            try {
                const r = await fetch('/api/settings/queue_enabled', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ value: next ? 'true' : 'false' }),
                });
                if (!r.ok) throw new Error('save failed');
                this._queueRaw = null;
            } catch (_e) {
                this.queueEnabled = !next;
                this.showToast(_i('update_failed'), 'danger');
            }
        },

        // "Plan queue" first turns on picking; Escape or Cancel leaves it.
        startPlanMode() {
            this.planMode = true;
            this.planSelected = [];
        },
        cancelPlanMode() {
            this.planMode = false;
            this.planSelected = [];
        },
        // What the planner can take: an open task that is no draft.
        planSelectable(task) {
            return task.status === 'open' && !task.draft && !task.archived;
        },
        togglePlanSelect(task) {
            const i = this.planSelected.indexOf(task.id);
            if (i >= 0) this.planSelected.splice(i, 1);
            else this.planSelected.push(task.id);
        },
        // Start the queue planner on the ticked tasks: an agent session that
        // records the dependencies between them, PUTs a run order and switches
        // the queue on. It plans only -- the queue still executes each task in
        // its own session. Opens its terminal so the plan is readable while it
        // is written; only one planner runs at a time (the server answers 409
        // for a second).
        async planQueue() {
            if (this.queuePlanning || !this.planSelected.length) return;
            this.queuePlanning = true;
            try {
                const r = await fetch('/api/queue/plan', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ids: this.planSelected }),
                });
                const d = await r.json().catch(() => ({}));
                if (!r.ok) {
                    this.showToast(d.detail || _i('update_failed'), 'danger');
                    return;
                }
                this.cancelPlanMode();
                this.showToast(_i('queue_plan_started'), 'success');
                this._openWhenLive(d.id);
            } catch (_e) {
                this.showToast(_i('update_failed'), 'danger');
            } finally {
                this.queuePlanning = false;
            }
        },

        // The queue split into one column per project -- the worker runs one
        // task per project at a time, so a project *is* the unit of execution
        // and the panel says so. Cross-project first (as in the sidebar), then
        // by name; inside a group the global queue order is preserved.
        get queueGroups() {
            const groups = new Map();
            for (const item of this.queue) {
                const key = item.project || PROJECT_NONE;
                if (!groups.has(key)) groups.set(key, { key, label: item.project || '', items: [] });
                groups.get(key).items.push(item);
            }
            return [...groups.values()].sort((a, b) => {
                if (a.key === PROJECT_NONE) return -1;
                if (b.key === PROJECT_NONE) return 1;
                return a.key.localeCompare(b.key);
            });
        },

        // Tasks of other columns queued for this column's directory. The worker
        // grants a lock request before it starts a queued task, so they run
        // here next, right after the live entries.
        queueCutIns(group) {
            return this.queueLockWaits.filter(w => w.projects.some(p => p.project === group.key));
        },

        // The lock request of a queued task, or ``undefined`` -- its own column
        // marks it with the projects whose directories it waits for.
        queueLockWait(item) {
            return this.queueLockWaits.find(w => w.task_id === item.id);
        },

        // How many entries of a column stay above its cut-ins: up to the last
        // live one (CSS ``order`` puts the cut-ins after them, see style.css).
        queueCut(group) {
            let cut = 0;
            group.items.forEach((item, i) => { if (this.taskRunPhase(item.id)) cut = i + 1; });
            return cut;
        },

        // Rewrite one column's order without disturbing any other project: the
        // stored queue stays one global sequence, and this substitutes the new
        // order into the slots that column already occupies.
        _mergeGroupOrder(groupKey, orderedItems) {
            const queue = [...orderedItems];
            return this.queue.map(t =>
                (t.project || PROJECT_NONE) === groupKey ? queue.shift() : t
            );
        },

        // 1-based position of a task *within its project*, or 0 when it is not
        // queued (falsy, so the board badge can gate on it directly). Within the
        // project is the number that says when a task runs -- the global index
        // would count tasks that run in parallel elsewhere.
        queuePosition(taskId) {
            const task = this.queue.find(t => t.id === taskId);
            if (!task) return 0;
            const key = task.project || PROJECT_NONE;
            return this.queue.filter(t => (t.project || PROJECT_NONE) === key)
                             .findIndex(t => t.id === taskId) + 1;
        },

        // The open dependencies queued *below* this entry in the same column --
        // e.g. after it was dragged up past them. It cannot run there and the
        // queue will just pass over it, so the panel flags the order as a
        // mistake. Other columns run in parallel; their order says nothing, so
        // cross-project blockers are left to the plain blocked note.
        queueDepsBelow(item, group) {
            const pos = group.items.findIndex(t => t.id === item.id);
            return this.blockingDeps(item).filter(
                d => group.items.findIndex(t => t.id === d.id) > pos);
        },

        queueMisordered(item, group) {
            return this.queueDepsBelow(item, group).length > 0;
        },

        // Hover text for a misordered entry ('' when it is not).
        queueMisorderedDetail(item, group) {
            const below = this.queueDepsBelow(item, group);
            if (!below.length) return '';
            return _i('queue_misordered') + '\n' + below.map(d => `#${d.id} ${d.title}`).join('\n');
        },

        queueHint() {
            if (!this.queue.length) return '';
            return this.queueEnabled ? _i('queue_running_hint') : _i('queue_paused_hint');
        },

        // Why the queue is passing over an entry, if it is. It stays queued and
        // the queue moves to the next task in that project, so saying nothing
        // would just look like the queue is stuck.
        queueItemNote(item) {
            const ended = (this.queueSkipped[item.id] || {}).reason === 'ended';
            if (ended) return _i('queue_ended');   // the one the user has to act on
            if ((this.queueSkipped[item.id] || {}).reason === 'limit') return this.queueLimitNote(item);
            if (this.isBlocked(item)) return _i('queue_blocked');
            if (!this.taskRunnable(item)) return _i('queue_agent_missing');
            const skip = this.queueSkipped[item.id];
            if (skip) return skip.reason === 'dirty' ? _i('queue_dirty') : _i('queue_locked');
            return '';
        },

        // A run a usage limit paused: when nTasker continues it.
        limitBadge(task) {
            return _i('limit_badge') + ' ' + this.formatAbsolute(task.limit_until);
        },

        // A Claude entry held back until the usage limit resets, with that time.
        queueLimitNote(item) {
            return _i('queue_limit') + ' ' + this.formatAbsolute(this.queueSkipped[item.id].until);
        },

        // Lock badge, inline: just the blocking ids -- or, for a directory
        // lock, the holder's id / the dirty project. A queue column is narrow --
        // spelling out the blockers' projects here would eat the title, and the
        // ids are what you act on.
        blockerLabel(item) {
            if ((this.queueSkipped[item.id] || {}).reason === 'ended') return _i('queue_ended_badge');
            if ((this.queueSkipped[item.id] || {}).reason === 'limit') {
                return this._toDate(this.queueSkipped[item.id].until)
                    .toLocaleTimeString(_locale(), { timeStyle: 'short' });
            }
            if (this.isBlocked(item)) return this.blockingDeps(item).map(d => `#${d.id}`).join(', ');
            if (!this.taskRunnable(item)) return '';
            const skip = this.queueSkipped[item.id];
            if (!skip) return '';
            return skip.reason === 'dirty' ? `dirty: ${skip.project}` : `#${skip.holder}`;
        },

        // The same blockers spelled out for the tooltip, naming the project of
        // any blocker that sits in another column -- a bare id would be
        // unfindable there, and cross-project blockers are the whole reason
        // dependencies matter to the queue.
        blockerDetail(item) {
            if ((this.queueSkipped[item.id] || {}).reason === 'ended') return _i('queue_ended');
            if ((this.queueSkipped[item.id] || {}).reason === 'limit') return this.queueLimitNote(item);
            if (!this.isBlocked(item)) {
                if (!this.taskRunnable(item)) return _i('queue_agent_missing');
                const skip = this.queueSkipped[item.id] || {};
                return skip.reason === 'dirty'
                    ? _i('queue_dirty') + '\n' + skip.project
                    : _i('queue_locked') + '\n' + skip.project + ' -- #' + skip.holder;
            }
            const own = item.project || PROJECT_NONE;
            const parts = this.blockingDeps(item).map(d => {
                const proj = d.project || PROJECT_NONE;
                const where = proj === own
                    ? ''
                    : ' ' + _i('dep_other_project', {name: d.project || _i('cross_project')});
                return `#${d.id} ${d.title}${where}`;
            });
            return _i('queue_blocked') + '\n' + parts.join('\n');
        },

        // ---- Drag & Drop: the queue panel ----
        // Two gestures. A board card dragged onto the panel -- anywhere on it,
        // the empty state included -- is appended to the queue. A queue entry
        // dragged inside the panel is reordered (edges) or linked (middle);
        // it is never a drop source for the board, and a running entry is not
        // draggable at all (nothing about it can change any more).
        //
        // Reordering stays inside one column -- dropping into a foreign column
        // would have to silently reassign the task's project, which belongs in
        // the edit dialog. Linking, by contrast, is *expected* to cross
        // columns: that is exactly how a cross-project dependency is made.

        // Whether the dragged board card can be queued: open, not archived,
        // an agent that can run it, and not queued already.
        _queueableDrag() {
            if (this.dragSource !== 'board' || this.draggedTaskId == null) return null;
            const task = this.tasks.find(t => t.id === this.draggedTaskId);
            if (!task || task.status !== 'open' || task.archived || task.draft) return null;
            if (!this.taskRunnable(task) || this.queuePosition(task.id)) return null;
            return task;
        },

        onQueuePanelDragOver(event) {
            const ok = !!this._queueableDrag();
            this.queuePanelOver = ok;
            if (event.dataTransfer) event.dataTransfer.dropEffect = ok ? 'move' : 'none';
        },

        onQueuePanelDragLeave(event) {
            const related = event.relatedTarget;
            if (!related || !event.currentTarget.contains(related)) this.queuePanelOver = false;
        },

        async onQueuePanelDrop() {
            const task = this._queueableDrag();
            this.queuePanelOver = false;
            this.draggedTaskId = null;
            if (!task) return;
            await this._saveQueue([...this.queue, task]);
        },

        onQueueItemDragOver(event, item) {
            if (this.draggedTaskId == null) return;
            if (this.dragSource !== 'queue') {   // a board card: the panel is the target
                this.queueOverId = null;
                this.onQueuePanelDragOver(event);
                return;
            }
            const dragged = this.queue.find(t => t.id === this.draggedTaskId);
            if (!dragged) {
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
                this.queueOverId = null;
                return;
            }
            if (this.draggedTaskId === item.id) {   // itself: no insertion line
                this.queueOverId = null;
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
                return;
            }
            const zone = this._dropZone(event);
            const sameColumn =
                (dragged.project || PROJECT_NONE) === (item.project || PROJECT_NONE);
            const ok = zone === 'link'
                ? this._canLink(this.draggedTaskId, item)
                : sameColumn;
            if (!ok) {
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
                this.queueOverId = null;
                return;
            }
            this.queueZone = zone;
            this.queueOverId = item.id;
            if (event.dataTransfer) event.dataTransfer.dropEffect = zone === 'link' ? 'link' : 'move';
        },

        // Commit: a link, or a reorder within one column -- the latter
        // substitutes the column back into the global queue so no other
        // project shifts.
        async onQueueDrop(event, item) {
            if (this.dragSource !== 'queue') {   // a board card lands anywhere: append
                await this.onQueuePanelDrop();
                return;
            }
            const id = this.draggedTaskId;
            const zone = this.queueZone;
            this.queueOverId = null;
            this.draggedTaskId = null;
            if (id == null || id === item.id) return;
            const task = this.queue.find(t => t.id === id);
            if (!task) return;   // not a queue entry
            if (zone === 'link') {
                await this.setDependency(id, item);
                return;
            }
            const key = task.project || PROJECT_NONE;
            if ((item.project || PROJECT_NONE) !== key) return;   // foreign column
            const column = this.queue.filter(
                t => (t.project || PROJECT_NONE) === key && t.id !== id
            );
            let idx = column.findIndex(t => t.id === item.id);
            if (idx < 0) idx = column.length;
            else if (zone === 'after') idx += 1;
            column.splice(idx, 0, task);
            await this._saveQueue(this._mergeGroupOrder(key, column));
        },

        async removeFromQueue(id) {
            await this._saveQueue(this.queue.filter(t => t.id !== id));
        },

        // ---- Sidebar data ----
        async loadProjects() {
            // Projects are derived from tasks since v2.0: the response is a
            // plain list with __none__ first, then every name currently
            // referenced by at least one task.
            const [r, g] = await Promise.all([
                fetch('/api/projects'),
                fetch('/api/settings/project_groups'),
            ]);
            this.projects = await r.json();
            this.hiddenProjects = this.projects.filter(p => p.hidden).map(p => p.name);
            // 404 = never set -> no overrides.
            this.projectGroups = g.ok ? JSON.parse((await g.json()).value) : {};
        },

        async loadTags() {
            const r = await fetch('/api/tags');
            this.tags = await r.json();
        },

        async loadPhases() {
            const r = await fetch('/api/phases');
            this.phases = await r.json();
        },

        async loadPriorities() {
            const r = await fetch('/api/priorities');
            this.priorities = await r.json();
        },

        // ---- Tasks ----
        // Build URLSearchParams shared by /api/tasks and /api/stats.
        // Repeats the `project`, `tag`, `phase`, `priority` keys for FastAPI list[str].
        _buildFilterParams() {
            const params = new URLSearchParams();
            for (const v of this.projectFilter) params.append('project', v);
            for (const v of this.tagFilter) params.append('tag', v);
            for (const v of this.phaseFilter) params.append('phase', v);
            for (const v of this.priorityFilter) params.append('priority', v);
            if (this.filter.search) params.set('search', this.filter.search);
            return params;
        },

        async loadTasks() {
            const [rows] = await Promise.all([this._fetchTasks(this.viewMode), this.loadFollowups()]);
            this.tasks = this._mergeTasks(rows);
            await this.loadCounts();
        },

        // ---- Follow-ups (agents' `finish --next`; only the user decides) ----
        // Reloaded with the task list, so the project filter and the search box apply to both.
        async loadFollowups() {
            const params = new URLSearchParams();
            for (const v of this.projectFilter) params.append('project', v);
            if (this.filter.search) params.set('search', this.filter.search);
            try {
                const r = await fetch('/api/followups?' + params);
                if (r.ok) this.followups = await r.json();
            } catch (_e) { /* leave the last known list */ }
        },

        // "Create task": the new-task form, prefilled and editable; saving it
        // Folds / unfolds the follow-ups card; the choice survives reloads.
        toggleFollowupsOpen() {
            this.followupsOpen = !this.followupsOpen;
            localStorage.setItem(LS_KEY_FOLLOWUPS_OPEN, this.followupsOpen ? '1' : '0');
        },

        // accepts the follow-up (see createTask).
        acceptFollowup(f) {
            this.form.title = f.title;
            this.form.description = f.description;
            this.form.project = f.project || '';
            this.form.followupId = f.id;
            this.formOpen = true;
            this.formMoreOpen = true;
            if (this.claudeView !== null) location.hash = '#/';
            this.$nextTick(() => {
                const el = this.$refs.titleInput;
                if (!el) return;
                el.focus();
                el.scrollIntoView({ block: 'nearest' });
            });
        },

        async rejectFollowup(f) {
            const r = await fetch(`/api/followups/${f.id}/reject`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ by: 'ui' }),
            });
            if (!r.ok) {
                this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
                return;
            }
            if (this.form.followupId === f.id) this.form.followupId = null;
            this.showToast(_i('followup_rejected'), 'success');
            await this.loadTasks();
        },

        // Opens the decision dialog on ``task``'s open follow-ups, all unticked.
        // ``closing``: opened because the task was just closed -- its cached
        // row may not say ``done`` yet.
        openFollowupDecision(task, closing = false) {
            const items = this.openFollowups(task).map(f => ({ ...f, pick: false, fasttrack: false, queue: false }));
            if (items.length) this.fuDecision = { task, items, closing };
        },

        // Whether closing the decision dialog undecided deletes its follow-ups:
        // only once their task is done and ``keep_followups`` is off. While the
        // task is still being worked on they stay open, so the dialog can be
        // opened again until they are decided or the task is closed.
        fuDiscards() {
            const d = this.fuDecision;
            return !!d && !this.keepFollowups && (d.closing || d.task.status === 'done');
        },

        // The follow-up decision: picked items become tasks (with the
        // suggested title/description/project, fasttrack if ticked, and
        // appended to the queue if ticked), the rest is rejected.
        // ``later`` closes without deciding -- all stay open, or are deleted
        // when :func:`fuDiscards` says so. ``d`` defaults to the open dialog.
        async decideFollowups(later = false, d = this.fuDecision) {
            if (!d || this.fuBusy) return;
            this.fuBusy = true;
            let created = 0, rejected = 0, failed = false;
            try {
                if (later && this.fuDiscards()) {
                    for (const f of d.items) {
                        const r = await fetch(`/api/followups/${f.id}`, { method: 'DELETE' });
                        if (!r.ok) this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
                    }
                } else if (!later) {
                    for (const f of d.items) {
                        const r = await fetch(`/api/followups/${f.id}/${f.pick ? 'accept' : 'reject'}`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(f.pick ? { by: 'ui', fasttrack: f.fasttrack } : { by: 'ui' }),
                        });
                        if (!r.ok) {
                            this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
                            failed = true;
                        } else if (f.pick) {
                            created++;
                            if (!f.queue) continue;
                            const q = await fetch('/api/queue/run', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ id: (await r.json()).id }),
                            });
                            if (q.ok) this._applyQueue(await q.json());
                            else {
                                this.showToast(await this._errorDetail(q, 'update_failed'), 'danger');
                                failed = true;
                            }
                        } else rejected++;
                    }
                    if (!failed) this.showToast(_i('followups_decided', { created, rejected }), 'success');
                }
                this.fuDecision = null;
            } finally {
                this.fuBusy = false;
            }
            await this.refreshAll();
            this.loadRunReport();
            this._askTree(d.task);
        },

        // The run view card's X: rejects all of ``task``'s open follow-ups at
        // once -- the same as deciding with nothing ticked, without the dialog.
        rejectAllFollowups(task) {
            const items = this.openFollowups(task).map(f => ({ ...f, pick: false }));
            if (items.length) this.decideFollowups(false, { task, items, closing: false });
        },

        openFollowups(task) {
            return (task.followups || []).filter(f => f.state === 'open');
        },

        followupStateLabel(f) {
            return _i('followup_state_' + f.state, { id: f.task_id });
        },

        followupBadgeTitle(task) {
            return _i('followups') + '\n' + (task.followups || [])
                .map(f => `${f.title} — ${this.followupStateLabel(f)}`).join('\n');
        },

        // Rows for ``view`` ('list' | 'kanban') under the current filters.
        async _fetchTasks(view) {
            const params = this._buildFilterParams();
            // In-group ordering: priority rank (default) or manual sort_order.
            params.set('sort', this.sortMode);
            // Kanban view always shows non-archived tasks (open + done) so
            // the Done column has content; status tabs are irrelevant here.
            if (view === 'kanban') {
                params.set('archived', 'false');
            } else if (this.tab === 'open') {
                params.set('status', 'open');
                params.set('archived', 'false');
            } else if (this.tab === 'done') {
                params.set('status', 'done');
                params.set('archived', 'false');
            } else if (this.tab === 'archive') {
                params.set('archived', 'true');
            }

            const r = await fetch('/api/tasks?' + params.toString());
            return await r.json();
        },

        // Reconcile freshly fetched rows into the existing task objects instead
        // of replacing them wholesale. Alpine's keyed x-for skips a row whose
        // scope object is identical, so a refresh that touched one task
        // re-renders one card instead of every card on the board -- the
        // difference between ~350ms and ~20ms of blocked main thread at 500
        // tasks. Rows that are genuinely new get `_expanded` seeded; rows that
        // survive keep theirs (a background poll no longer collapses an open
        // description).
        _mergeTasks(rows) {
            const byId = new Map(this.tasks.map(t => [t.id, t]));
            return rows.map(row => {
                const cur = byId.get(row.id);
                if (!cur) return { ...row, _expanded: false };
                for (const [k, v] of Object.entries(row)) {
                    if (!_sameValue(cur[k], v)) cur[k] = v;
                }
                return cur;
            });
        },

        async loadCounts() {
            // One roundtrip via /api/stats; honors current project + tag + phase + search filter.
            const params = this._buildFilterParams();
            const r = await fetch('/api/stats?' + params.toString());
            this.counts = await r.json();
        },

        // Reset the search box (clear-button in the search field) and reload.
        clearSearch() {
            this.filter.search = '';
            this.loadTasks();
        },

        // True iff any search/filter is narrowing the visible tasks.
        get hasActiveFilters() {
            return !!this.filter.search ||
                this.projectFilter.length > 0 ||
                this.tagFilter.length > 0 ||
                this.phaseFilter.length > 0 ||
                this.priorityFilter.length > 0;
        },

        // "Show all tasks": clear the search box and every filter (project,
        // tag, phase, priority) in one go, persist the empty filters, reload.
        clearAllFilters() {
            this.filter.search = '';
            this.projectFilter = [];
            this.tagFilter = [];
            this.phaseFilter = [];
            this.priorityFilter = [];
            this.persistProjectFilter();
            this.persistTagFilter();
            this.persistPhaseFilter();
            this.persistPriorityFilter();
            this.syncFormProjectFromFilter();
            this.loadTasks();
            this.loadCounts();
        },

        // ---- Task CRUD ----
        async createTask(run = false) {
            // Commit any pending tag / lock input before submit.
            this.commitTagInput('form');
            this.commitLockInput('form');
            // Title is optional -- the server falls back to the start of the
            // description. Require at least one of the two so we don't create
            // an empty task. Project is optional (empty = cross-project).
            if (!this.form.title.trim() && !this.form.description.trim()) return;
            // A misc task relates to no other project: no deps, no locks.
            const misc = this.isMisc(this.form.project);
            const body = {
                project: this.form.project || null,
                title: this.form.title.trim(),
                description: this.form.description.trim() || null,
                phase: this.form.phase || null,
                priority: this.form.priority || 'normal',
                agent: this.form.agent || null,
                model: this.form.model || null,
                tags: this.form.tags,
                depends: misc ? [] : this.form.depends.map(d => d.id),
                locks: misc ? [] : this.form.locks,
                draft: this.form.draft,
                fasttrack: this.form.fasttrack,
                fail_continue: this.form.fasttrack && this.form.fail_continue,
            };
            if (typeof this.pluginCreatePayload === 'function') this.pluginCreatePayload(body);
            // From a follow-up: the same task, created by accepting it.
            const followupId = this.form.followupId;
            if (followupId) body.by = 'ui';
            const r = await fetch(followupId ? `/api/followups/${followupId}/accept` : '/api/tasks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!r.ok) {
                this.showToast(await this._errorDetail(r, 'create_failed'), 'danger');
                return;
            }
            const created = await r.json();
            this.resetNewTaskForm();
            // A follow-up opened the form for this one task: once it is
            // created, the form has done its job -- close it.
            if (followupId && this.formOpen) this.toggleNewTaskForm();
            // Keep project selection for rapid same-project entry.
            await this.refreshAll();
            // Create + Run: queue the fresh task at the front of its lane. Its
            // own toast replaces the create toast below.
            if (run && this.taskRunnable(created)) {
                this.runNext(created);
                return;
            }
            // The task is saved, but an active filter (project/phase/tag/
            // priority/status tab) may exclude it from the refreshed list --
            // without feedback that looks like a silent failure. Confirm the
            // save, and flag it when the new task is hidden by a filter.
            const visible = this.tasks.some(t => t.id === created.id);
            this.showToast(
                visible
                    ? _i('create_ok', {id: created.id})
                    : _i('create_ok_hidden', {id: created.id}),
                visible ? 'success' : 'info',
            );
        },

        async toggleStatus(task) {
            const newStatus = task.status === 'done' ? 'open' : 'done';
            await this.patch(task.id, { status: newStatus });
            await this.refreshAll();
        },

        async archiveTask(task) {
            await this.patch(task.id, { archived: true });
            await this.refreshAll();
        },

        // Flip a boolean task flag (`draft`, `fasttrack`) from the row's menu.
        async toggleFlag(task, flag) {
            await this.patch(task.id, { [flag]: !task[flag] });
            await this.refreshAll();
        },

        async unarchiveTask(task) {
            await this.patch(task.id, { archived: false });
            await this.refreshAll();
        },

        async deleteTask(task) {
            // Defensive guard: hard-deletion is only valid for archived tasks.
            // The button is conditionally rendered for archived rows only, but
            // we re-check here in case a recycled DOM node ever fires the
            // handler from a non-archived row.
            if (!task.archived) {
                this.showToast(_i('delete_only_archived'), 'danger');
                return;
            }
            if (!confirm(_i('confirm_delete', {title: task.title}))) return;
            const r = await fetch(`/api/tasks/${task.id}`, { method: 'DELETE' });
            if (!r.ok) {
                this.showToast(_i('delete_failed'), 'danger');
                return;
            }
            await this.refreshAll();
        },

        // Modal-side delete: archived-or-not, always confirms with the title.
        // The list-view delete button stays archived-only (safety against
        // accidental clicks). The modal is a deliberate user action, so we
        // let the user delete from any state.
        async deleteFromEdit() {
            if (!this.editing) return;
            const t = this.editing;
            if (!confirm(_i('confirm_delete', {title: t.title}))) return;
            const r = await fetch(`/api/tasks/${t.id}`, { method: 'DELETE' });
            if (!r.ok) {
                this.showToast(_i('delete_failed'), 'danger');
                return;
            }
            this.editing = null;
            await this.refreshAll();
        },

        startEdit(task) {
            // Clone (incl. tags + depends arrays) so cancel doesn't leak edits into the row.
            this.editing = {
                ...task,
                tags: [...(task.tags || [])],
                _tagInput: '',
                depends: (task.depends || []).map(d => ({ ...d })),
                _depInput: '',
                locks: [...(task.locks || [])],
                _lockInput: '',
            };
            if (typeof this.pluginStartEdit === 'function') this.pluginStartEdit(this.editing, task);
            this.depSuggest = [];
        },

        // While the edit dialog shows a queued task that has not started, the
        // queue must not start it (see ntasker.taskqueue.hold_for_edit) --
        // otherwise the run would get the text from before the edit. The
        // hold is renewed well within its server-side expiry and released
        // whenever the dialog closes, however it closes.
        _syncEditHold(editing) {
            const id = editing ? editing.id : null;
            if (id === this._editHoldId) return;
            if (this._editHoldId !== null) {
                clearInterval(this._editHoldTimer);
                fetch(`/api/queue/edit-hold/${this._editHoldId}`, { method: 'DELETE' }).catch(() => {});
                this._editHoldId = null;
            }
            if (id === null || !this.queue.some(t => t.id === id && this.queueNotStarted(t))) return;
            this._editHoldId = id;
            const hold = async () => {
                try {
                    const r = await fetch(`/api/queue/edit-hold/${id}`, { method: 'PUT' });
                    if (r.status === 409) {
                        clearInterval(this._editHoldTimer);
                        this.showToast(await this._errorDetail(r, 'update_failed'), 'danger');
                    }
                } catch (_e) { /* next renewal retries */ }
            };
            hold();
            this._editHoldTimer = setInterval(hold, 10000);
        },

        openReport(task) {
            this.reportTask = task;
            this.reportHtml = renderMarkdown(task.report || '');
        },

        closeReport() {
            this.reportTask = null;
        },

        // Open the pick-up dialog on the sessions running elsewhere right now.
        // Pre-selects the project for the folded-away list of finished ones when
        // the board is filtered to exactly one -- those are only findable inside
        // the directories of a single project.
        openSessionPicker() {
            const chosen = this.projectFilter.filter(n => n !== PROJECT_NONE);
            if (chosen.length === 1) this.pickerProject = chosen[0];
            this.sessionPicker = true;
            this.loadPickerRows();
        },

        closeSessionPicker() {
            if (this.pickerBusyId) return;  // a pick-up is running; let it finish
            this.sessionPicker = false;
        },

        async loadPickerRows() {
            this.pickerLoading = true;
            try {
                const r = await fetch('/api/claude/sessions/live');
                const body = r.ok ? await r.json() : {};
                this.pickerRows = body.sessions || [];
                if (r.ok) this.sessionDiscovery = body.discovery === true;
            } catch (e) {
                this.pickerRows = [];
            } finally {
                this.pickerLoading = false;
            }
        },

        togglePickerPast() {
            this.pickerPast = !this.pickerPast;
            if (this.pickerPast) this.loadPastRows();
        },

        async loadPastRows() {
            if (!this.pickerProject) {
                this.pickerPastRows = [];
                return;
            }
            this.pickerPastLoading = true;
            try {
                const url = `/api/claude/sessions/discovered?project=${encodeURIComponent(this.pickerProject)}`;
                const r = await fetch(url);
                this.pickerPastRows = r.ok ? (await r.json()).sessions : [];
            } catch (e) {
                this.pickerPastRows = [];
            } finally {
                this.pickerPastLoading = false;
            }
        },

        // Take a terminal conversation over in one click: end it if it is still
        // running, give it a task -- the one it already belongs to, else a fresh
        // one -- and open it right here. That last step is the whole point: the
        // user wanted to carry on, not just file it.
        async pickUpSession(row) {
            if (this.pickerBusyId) return;
            this.pickerBusyId = row.session_id;
            try {
                if (row.live && !(await this._endSession(row))) return;
                const id = row.task_id || await this._taskForSession(row);
                if (!id) return;
                const r = await fetch(`/api/claude/sessions/${id}/adopt`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ session_id: row.session_id, cwd: row.cwd }),
                });
                if (!r.ok) {
                    this.showToast(await this._errorDetail(r, 'session_adopt_failed'), 'danger');
                    return;
                }
                await this.loadTasks();
                this.pickerBusyId = '';
                this.closeSessionPicker();
                const task = this.tasks.find(t => t.id === id);
                if (task) this.resumeTask(task);
            } finally {
                this.pickerBusyId = '';
            }
        },

        // SIGTERM the running session and wait for it to be gone -- two
        // processes on one transcript would fight over it. The server does the
        // waiting; a session that refuses to go comes back as an error.
        async _endSession(row) {
            const r = await fetch(`/api/claude/sessions/discovered/${row.session_id}/end`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
            });
            if (!r.ok) {
                this.showToast(await this._errorDetail(r, 'session_end_failed'), 'danger');
                await this.loadPickerRows();
                if (this.pickerPast) await this.loadPastRows();
                return false;
            }
            return true;
        },

        // A session with no task yet gets one, named after what was asked first.
        async _taskForSession(row) {
            const r = await fetch('/api/tasks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: (row.preview || '').slice(0, 80) || _i('session_untitled'),
                    project: row.project || null,
                    phase: 'wip',
                }),
            });
            if (!r.ok) {
                this.showToast(await this._errorDetail(r, 'create_failed'), 'danger');
                return 0;
            }
            return (await r.json()).id;
        },

        // "New project": ask for name, sub-folder and group every time --
        // nothing is prefilled from the last run on purpose.
        async openNewProject() {
            this.newProject = { name: '', folder: '', group: '', gitInit: true, startAgent: false, error: '' };
            try {
                const r = await fetch('/api/projects/folders');
                if (r.ok) this.newProjectOptions = await r.json();
            } catch (_e) { /* offline -- the form still opens, the server rejects */ }
            // Groups also come from the sidebar's automatic families.
            const groups = new Set([...(this.newProjectOptions.groups || []), ...this.familyNames]);
            this.newProjectOptions.groups = [...groups].sort((a, b) => a.localeCompare(b));
        },

        closeNewProject() {
            if (!this.newProjectBusy) this.newProject = null;
        },

        // Where the directory will land -- shown live under the form.
        get newProjectPath() {
            const np = this.newProject;
            const base = this.newProjectOptions.base;
            if (!np || !base) return '';
            const parts = [np.folder.trim().replace(/^\/+|\/+$/g, ''), np.name.trim()].filter(Boolean);
            return base.replace(/\/+$/, '') + '/' + parts.join('/');
        },

        get newProjectValid() {
            const np = this.newProject;
            return !!(np && this.newProjectOptions.base && np.name.trim() && np.folder.trim() && np.group.trim());
        },

        async submitNewProject() {
            if (!this.newProjectValid || this.newProjectBusy) return;
            const np = this.newProject;
            this.newProjectBusy = true;
            np.error = '';
            try {
                const r = await fetch('/api/projects/create', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: np.name, folder: np.folder, group: np.group, git_init: np.gitInit,
                    }),
                });
                if (!r.ok) {
                    np.error = await this._errorDetail(r, 'create_failed');
                    return;
                }
                const created = await r.json();
                this.newProjectBusy = false;
                this.newProject = null;
                await this.loadProjects();
                // Filter to the new project: it has no open tasks yet and would
                // otherwise hide behind the "Empty" switch.
                this.projectFilter = [created.project];
                this.persistProjectFilter();
                this.syncFormProjectFromFilter();
                await this.refreshAll();
                if (created.git_error) {
                    this.showToast(_i('new_project_git_failed', { error: created.git_error }), 'info');
                } else {
                    this.showToast(_i('new_project_created', { path: created.path }), 'success');
                }
                if (np.startAgent && this.agentAvailable(this.defaultAgent)) {
                    await this.quickRunForProject(created.project);
                }
            } catch (_e) {
                np.error = _i('create_failed');
            } finally {
                this.newProjectBusy = false;
            }
        },

        // Escape / click-outside on the edit modal. A plugin modal opened from
        // the edit dialog (the context picker, say) lives outside it in the
        // DOM, so every click in it reads as "outside" -- while such a modal
        // reports itself open, the edit dialog stays.
        closeEdit() {
            if (typeof this.pluginModalOpen === 'function' && this.pluginModalOpen()) return;
            this.editing = null;
        },

        async saveEdit() {
            // Commit any pending tag / lock input before save.
            this.commitTagInput('edit');
            this.commitLockInput('edit');
            const t = this.editing;
            // Title is optional -- the server falls back to the start of the
            // description. Require at least one of the two.
            if (!(t.title || '').trim() && !(t.description || '').trim()) return;
            const misc = this.isMisc(t.project);
            const body = {
                title: t.title,
                description: t.description,
                project: t.project || null,
                phase: t.phase || null,
                priority: t.priority || 'normal',
                agent: t.agent || null,
                model: t.model || null,
                tags: t.tags,
                depends: misc ? [] : (t.depends || []).map(d => d.id),
                locks: misc ? [] : (t.locks || []),
                draft: !!t.draft,
                fasttrack: !!t.fasttrack,
                fail_continue: !!t.fasttrack && !!t.fail_continue,
            };
            const r = await fetch(`/api/tasks/${t.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!r.ok) {
                this.showToast(await this._errorDetail(r, 'save_failed'), 'danger');
                return;
            }
            this.editing = null;
            await this.refreshAll();
        },

        // Enter in a dialog triggers its default action. Bound on the modal
        // root so it catches Enter bubbling up from any field. Skips a
        // <textarea> on plain Enter (that's a newline -- use Ctrl/Cmd+Enter to
        // submit) and bails when a child handler already consumed the event
        // (combobox inputs preventDefault to accept a suggestion / commit a tag).
        onDialogEnter(event, action) {
            if (event.defaultPrevented) return;
            const tag = (event.target.tagName || '').toLowerCase();
            if (tag === 'textarea' && !(event.ctrlKey || event.metaKey)) return;
            event.preventDefault();
            action();
        },

        // Pull a server-supplied error message out of a failed response,
        // falling back to a generic localized key. Used so dependency
        // validation errors (cycle / missing / self) surface verbatim.
        async _errorDetail(response, fallbackKey) {
            try {
                const body = await response.json();
                if (body && typeof body.detail === 'string') return body.detail;
            } catch (_e) { /* not JSON */ }
            return _i(fallbackKey);
        },

        // ``quiet`` suppresses the generic failure toast for callers that report
        // the server's own message instead -- two toasts for one failure, the
        // first of them content-free, is worse than either alone.
        async patch(id, body, quiet = false) {
            const r = await fetch(`/api/tasks/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!r.ok && !quiet) {
                this.showToast(_i('update_failed'), 'danger');
            }
            // Every UI path that closes a task passes here: ask for the end
            // decision of a tree that is now finished.
            if (r.ok && body.status === 'done') this._afterDone(id);
            return r;
        },

        // After any write, refresh tasks + sidebar counts (projects, tags, phases, priorities).
        async refreshAll() {
            await Promise.all([
                this.loadProjects(),
                this.loadTags(),
                this.loadPhases(),
                this.loadPriorities(),
                this.loadQueue(),
                this.loadOutcomes(),
                this.loadWorktrees(),
                this.loadInbox(),
            ]);
            this.pruneStaleProjectFilter();

            this.pruneStaleTagFilter();
            await this.loadTasks();
        },

        // ---- Live updates (poll a cheap change token) ----
        // The CLI and the API both write straight to SQLite, so a write from
        // any source -- another browser tab, the CLI, or Claude via the CLI --
        // bumps /api/changes (the DB file's mtime). We poll it on an interval
        // and refetch only when the token changed, so phase transitions
        // (planned -> wip -> review -> done) and every other change reflect
        // within ~5s without a manual reload and without repeatedly pulling
        // the full task list. Own actions still refresh eagerly (see refreshAll).
        startChangePolling() {
            // The baseline was seeded in init(), before the initial fetch;
            // only when that read failed (server not reachable) is it still
            // null, and the first tick then seeds it.
            this._changeTimer = setInterval(() => {
                this._pollChanges();
                // Busy indicators must self-heal. A worker restart (e.g.
                // `serve --reload`, a crash) wipes the in-memory session
                // registry without touching the DB, so the change token never
                // bumps -- _pollChanges alone would never notice. Re-poll the
                // live-session set on its own cadence so a spinner for a
                // vanished session clears within ~5s instead of forever.
                if (this.claudeAvailable) this.loadClaudeSessions();
            }, 5000);
        },

        async _pollChanges() {
            let token;
            try {
                const r = await fetch('/api/changes');
                if (!r.ok) return;
                token = (await r.json()).v;
            } catch {
                return;   // server momentarily unreachable (restart) -- retry next tick
            }
            if (this._changeToken == null) {   // first successful read = baseline
                this._changeToken = token;
                return;
            }
            if (token === this._changeToken) return;
            this._changeToken = token;
            // Don't re-render mid-drag (an HTML5 drag aborts if its node is
            // replaced); onCardDragEnd applies the deferred refresh.
            if (this.draggedTaskId != null) {
                this._liveRefreshPending = true;
                return;
            }
            this.refreshAll();
            this.loadRunReport();
        },

        // ---- Tag input helpers (shared by new-task form & edit-modal) ----
        // `which` = 'form' | 'edit' selects the target list.
        _tagBucket(which) {
            return which === 'edit' ? this.editing : this.form;
        },

        _tagInputProp(which) {
            return which === 'edit' ? '_tagInput' : 'tagInput';
        },

        commitTagInput(which) {
            const bucket = this._tagBucket(which);
            if (!bucket) return;
            const key = this._tagInputProp(which);
            const raw = (bucket[key] || '').trim().toLowerCase();
            if (!raw) return;
            // Allow comma-separated batch entry: "alpha, beta" -> two tags.
            const candidates = raw.split(',').map(s => s.trim()).filter(Boolean);
            for (const c of candidates) {
                if (!bucket.tags.includes(c)) bucket.tags.push(c);
            }
            bucket[key] = '';
        },

        onTagKeydown(event, which) {
            const bucket = this._tagBucket(which);
            if (!bucket) return;
            const key = this._tagInputProp(which);
            // Comma also commits.
            if (event.key === ',') {
                event.preventDefault();
                this.commitTagInput(which);
                return;
            }
            // Left arrow at the very start of an empty/anchored input steps the
            // caret into the chip row (focus the last chip).
            if (event.key === 'ArrowLeft'
                && event.target.selectionStart === 0
                && event.target.selectionEnd === 0
                && bucket.tags.length > 0) {
                event.preventDefault();
                this._setTagCaret(which, bucket.tags.length - 1);
                return;
            }
            // Backspace on empty input removes the last tag (caret stays at input).
            if (event.key === 'Backspace' && !bucket[key]) {
                if (bucket.tags.length > 0) bucket.tags.pop();
            }
        },

        // ---- Chip caret navigation (keyboard tag editing) ----
        // Move the caret and pull DOM focus onto the matching element. idx = -1
        // focuses the text input; otherwise the chip at idx (caret to its left).
        _setTagCaret(which, idx) {
            this.tagCaret[which] = idx;
            this.$nextTick(() => this._focusTagCaret(which));
        },

        _focusTagCaret(which) {
            const idx = this.tagCaret[which];
            if (idx === -1) {
                const inp = document.getElementById('taginput-' + which);
                if (inp) inp.focus();
                return;
            }
            const chips = document.querySelectorAll(
                '[data-chips="' + which + '"] [data-chip]');
            const el = chips[idx];
            if (el) {
                el.focus();
            } else {
                // Caret ran past the last chip -> fall back to the input.
                this.tagCaret[which] = -1;
                const inp = document.getElementById('taginput-' + which);
                if (inp) inp.focus();
            }
        },

        // Keydown on a focused chip (idx = the chip right of the caret).
        onChipKeydown(event, which, idx) {
            const bucket = this._tagBucket(which);
            if (!bucket) return;
            const len = bucket.tags.length;
            const k = event.key;
            if (k === 'ArrowLeft') {
                event.preventDefault();
                this._setTagCaret(which, Math.max(0, idx - 1));
            } else if (k === 'ArrowRight') {
                event.preventDefault();
                this._setTagCaret(which, idx + 1 >= len ? -1 : idx + 1);
            } else if (k === 'Backspace') {
                // Remove the chip LEFT of the caret.
                event.preventDefault();
                if (idx > 0) {
                    bucket.tags.splice(idx - 1, 1);
                    this._setTagCaret(which, idx - 1);
                }
            } else if (k === 'Delete') {
                // Remove the chip RIGHT of the caret (the focused one).
                event.preventDefault();
                bucket.tags.splice(idx, 1);
                this._setTagCaret(which, idx >= bucket.tags.length ? -1 : idx);
            } else if (k === 'Escape') {
                event.preventDefault();
                this._setTagCaret(which, -1);
            } else if (k.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
                // Any printable key resumes typing in the text input.
                event.preventDefault();
                bucket[this._tagInputProp(which)] += k;
                this._setTagCaret(which, -1);
            }
        },

        removeTagFromForm(idx) {
            this.form.tags.splice(idx, 1);
            this.tagCaret.form = -1;
        },

        removeTagFromEditing(idx) {
            if (this.editing) this.editing.tags.splice(idx, 1);
            this.tagCaret.edit = -1;
        },

        // ---- Directory-lock chips (form + edit) ----
        // Extra projects whose directories the run holds (see docs/
        // directory-locks.md). Same chip pattern as tags, minus the caret
        // dance: enter / comma commit, backspace on an empty input pops. The
        // own project is dropped here too, so the chips mirror what the
        // server will store. Suggestions are the known project names in a
        // combobox like the project input's; picking one (click / Tab /
        // Enter) turns straight into a chip.
        _lockBucket(which) {
            return which === 'edit' ? this.editing : this.form;
        },
        _lockInputProp(which) {
            return which === 'edit' ? '_lockInput' : 'lockInput';
        },
        commitLockInput(which) {
            const bucket = this._lockBucket(which);
            if (!bucket) return;
            const key = this._lockInputProp(which);
            const own = bucket.project || '';
            for (const c of (bucket[key] || '').split(',').map(s => s.trim()).filter(Boolean)) {
                if (c !== own && !bucket.locks.includes(c)) bucket.locks.push(c);
            }
            bucket[key] = '';
        },
        // Known project names matching the typed query, minus the own project
        // and the locks already chipped.
        lockSuggestions(which) {
            const bucket = this._lockBucket(which);
            if (!bucket) return [];
            const q = (bucket[this._lockInputProp(which)] || '').trim().toLowerCase();
            if (!q) return [];
            const own = bucket.project || '';
            const names = this.projectNames.filter(n => n !== own && !bucket.locks.includes(n));
            return this._rankProjectNames(q, names);
        },
        selectLock(which, name) {
            const bucket = this._lockBucket(which);
            if (!bucket) return;
            if (name !== (bucket.project || '') && !bucket.locks.includes(name)) bucket.locks.push(name);
            bucket[this._lockInputProp(which)] = '';
            this.lockHighlight[which] = -1;
        },
        // Arrows move the highlight; Tab / Enter accept a suggestion (Tab
        // falls back to the top match); Enter / comma on free text commit it
        // verbatim; Backspace on an empty input pops the last chip.
        onLockKeydown(event, which) {
            const bucket = this._lockBucket(which);
            if (!bucket) return;
            const key = this._lockInputProp(which);
            const sugg = this.lockSuggestions(which);
            const hi = this.lockHighlight[which];
            const k = event.key;
            if (k === 'ArrowDown' || k === 'ArrowUp') {
                event.preventDefault();
                if (!sugg.length) { this.lockHighlight[which] = -1; return; }
                let i = hi + (k === 'ArrowDown' ? 1 : -1);
                if (i < 0) i = sugg.length - 1;
                else if (i >= sugg.length) i = 0;
                this.lockHighlight[which] = i;
            } else if (k === 'Tab' && sugg.length) {
                event.preventDefault();
                this.selectLock(which, hi >= 0 && hi < sugg.length ? sugg[hi] : sugg[0]);
            } else if (k === 'Enter' && hi >= 0 && hi < sugg.length) {
                event.preventDefault();
                this.selectLock(which, sugg[hi]);
            } else if (k === 'Enter' || k === ',') {
                if (!(bucket[key] || '').trim()) return;   // plain Enter submits the form
                event.preventDefault();
                this.commitLockInput(which);
            } else if (k === 'Backspace' && !bucket[key] && bucket.locks.length) {
                bucket.locks.pop();
            }
        },
        removeLockFrom(which, idx) {
            const bucket = this._lockBucket(which);
            if (bucket) bucket.locks.splice(idx, 1);
        },
        // Tooltip for the lock badge on a row / card: one project per line.
        lockBadgeTitle(task) {
            return _i('task_locks_badge') + '\n' + (task.locks || []).join('\n');
        },

        tagSuggestions(which) {
            const bucket = this._tagBucket(which);
            if (!bucket) return [];
            const key = this._tagInputProp(which);
            const q = (bucket[key] || '').trim().toLowerCase();
            if (!q) return [];
            const present = new Set(bucket.tags);
            return this.tags
                .map(t => t.name)
                .filter(name => name.includes(q) && !present.has(name))
                .slice(0, 8);
        },

        selectSuggestion(which, name) {
            const bucket = this._tagBucket(which);
            if (!bucket) return;
            const key = this._tagInputProp(which);
            if (!bucket.tags.includes(name)) bucket.tags.push(name);
            bucket[key] = '';
            this.tagHighlight[which] = -1;
        },

        // Move the dropdown highlight (dir = +1 down / -1 up), wrapping around.
        // Resets to -1 when there are no suggestions.
        onTagArrow(which, dir) {
            const n = this.tagSuggestions(which).length;
            if (!n) { this.tagHighlight[which] = -1; return; }
            let i = this.tagHighlight[which] + dir;
            if (i < 0) i = n - 1;
            else if (i >= n) i = 0;
            this.tagHighlight[which] = i;
        },

        // Enter in a tag-input. If a suggestion is highlighted, pick it.
        // Otherwise let the event fall through: in the new-task form that
        // submits the form (createTask commits any typed tag first); in the
        // edit modal -- which has no <form> -- commit the typed tag instead.
        onTagEnter(event, which) {
            const sugg = this.tagSuggestions(which);
            const hi = this.tagHighlight[which];
            if (sugg.length && hi >= 0 && hi < sugg.length) {
                event.preventDefault();
                this.selectSuggestion(which, sugg[hi]);
                return;
            }
            if (which === 'edit') {
                event.preventDefault();
                this.commitTagInput(which);
            }
        },

        // Tab in a tag-input with a partial query: complete to a suggestion and
        // add it straight away (highlighted one if any, else the first match),
        // instead of letting Tab move focus out of the field.
        onTagTab(event, which) {
            const sugg = this.tagSuggestions(which);
            if (!sugg.length) return;
            const hi = this.tagHighlight[which];
            const pick = (hi >= 0 && hi < sugg.length) ? sugg[hi] : sugg[0];
            event.preventDefault();
            this.selectSuggestion(which, pick);
        },

        // ---- Project input autocomplete (new-task form & edit modal) ----
        // Single-value combobox over existing project names. Mirrors the tag
        // input's keyboard handling: arrows highlight, Tab/Enter accept.
        // `which` = 'form' | 'edit'.
        _projectBucket(which) {
            return which === 'edit' ? this.editing : this.form;
        },

        // Matching project names for the current query, ranked: exact match
        // first, then startswith, then contains. Non-matches are dropped.
        projectSuggestions(which) {
            const bucket = this._projectBucket(which);
            if (!bucket) return [];
            const q = (bucket.project || '').trim().toLowerCase();
            if (!q) return [];
            return this._rankProjectNames(q, this.projectNames);
        },

        // `names` ranked against the lowercase query `q` (exact, startswith,
        // contains); non-matches dropped, at most 8.
        _rankProjectNames(q, names) {
            return names
                .map(name => {
                    const n = name.toLowerCase();
                    let rank = -1;
                    if (n === q) rank = 0;
                    else if (n.startsWith(q)) rank = 1;
                    else if (n.includes(q)) rank = 2;
                    return { name, rank };
                })
                .filter(e => e.rank >= 0)
                .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
                .map(e => e.name)
                .slice(0, 8);
        },

        // True iff the field holds the exact name of an existing project.
        // Empty / partial / unknown names are invalid (no cross-project here).
        isProjectValid(which) {
            const bucket = this._projectBucket(which);
            if (!bucket) return false;
            const q = (bucket.project || '').trim();
            if (!q) return false;
            return this.projectNames.includes(q);
        },

        // True iff the field holds a non-empty name that is NOT an existing
        // project -- i.e. a brand-new project. Such a name is accepted (the
        // task is creatable); its directory is created on first run.
        isNewProject(which) {
            const bucket = this._projectBucket(which);
            if (!bucket) return false;
            const q = (bucket.project || '').trim();
            if (!q) return false;
            return !this.projectNames.includes(q);
        },

        // Notice shown under the project input for a new project: where the
        // directory will be created (when a projects base is configured and the
        // name is relative), or a hint to configure one otherwise.
        newProjectMessage(which) {
            const bucket = this._projectBucket(which);
            if (!bucket) return '';
            const q = (bucket.project || '').trim();
            if (!q || this.projectNames.includes(q)) return '';
            if (this.projectsBase && !q.startsWith('/')) {
                const sep = this.projectsBase.endsWith('/') ? '' : '/';
                return _i('project_will_create', { path: this.projectsBase + sep + q });
            }
            return _i('project_no_base_hint');
        },

        selectProject(which, name) {
            const bucket = this._projectBucket(which);
            if (!bucket) return;
            bucket.project = name;
            this.projectHighlight[which] = -1;
        },

        // Move the dropdown highlight (dir = +1 down / -1 up), wrapping around.
        onProjectArrow(which, dir) {
            const n = this.projectSuggestions(which).length;
            if (!n) { this.projectHighlight[which] = -1; return; }
            let i = this.projectHighlight[which] + dir;
            if (i < 0) i = n - 1;
            else if (i >= n) i = 0;
            this.projectHighlight[which] = i;
        },

        // Move focus to the next focusable control after `el`, skipping the
        // suggestion dropdown so Tab lands on the next form field, not a
        // dropdown item. Scoped to the enclosing form / modal.
        _focusNextFrom(el) {
            if (!el) return;
            const scope = el.closest('form, .modal-content') || document;
            const focusables = Array.from(
                scope.querySelectorAll('input, select, textarea, button'))
                .filter(n => !n.disabled && n.tabIndex !== -1
                    && n.offsetParent !== null && !n.closest('.dropdown-menu'));
            const i = focusables.indexOf(el);
            if (i >= 0 && i + 1 < focusables.length) focusables[i + 1].focus();
        },

        // Tab behaviour:
        //  - an arrow-highlighted suggestion always wins (accept it);
        //  - otherwise, if the field is already an exact match, leave it be and
        //    let Tab move focus on (never silently swap to a contains-match);
        //  - otherwise complete to the top-ranked suggestion.
        // When Tab makes a selection it suppresses the native focus move, so we
        // advance focus to the next field manually afterwards.
        onProjectTab(event, which) {
            const sugg = this.projectSuggestions(which);
            const hi = this.projectHighlight[which];
            if (hi >= 0 && hi < sugg.length) {
                event.preventDefault();
                this.selectProject(which, sugg[hi]);
                this._focusNextFrom(event.target);
                return;
            }
            if (this.isProjectValid(which)) return;
            if (!sugg.length) return;
            event.preventDefault();
            this.selectProject(which, sugg[0]);
            this._focusNextFrom(event.target);
        },

        // Enter accepts a highlighted suggestion; otherwise it falls through
        // (submits the new-task form; no-op in the edit modal, which has no form).
        onProjectEnter(event, which) {
            const sugg = this.projectSuggestions(which);
            const hi = this.projectHighlight[which];
            if (sugg.length && hi >= 0 && hi < sugg.length) {
                event.preventDefault();
                this.selectProject(which, sugg[hi]);
            }
        },

        // ---- Drop targets on the new-task form's chip inputs ----
        // A sidebar project dropped on "Also locks" becomes a lock chip, a
        // board / queue card dropped on "Depends on" a dependency chip.
        // `kind` = 'lock' | 'dep'. Both events are always cancelled: the text
        // input inside is a native drop target, and left alone the browser
        // would paste the drag's text/plain payload (the id / name) into it.
        // The payload doubles as the fallback when the drag state is gone.
        _chipDropPayload(event, kind) {
            const raw = event.dataTransfer ? event.dataTransfer.getData('text/plain') : '';
            if (kind === 'lock') {
                const name = this.draggedProject ?? raw;
                return this.projectNames.includes(name) ? name : null;
            }
            const id = this.draggedTaskId ?? (/^\d+$/.test(raw) ? Number(raw) : null);
            return this.tasks.find(t => t.id === id) || this.queue.find(t => t.id === id) || null;
        },
        onChipDragOver(event, kind) {
            event.preventDefault();
            const ok = kind === 'lock' ? this.draggedProject !== null : this.draggedTaskId != null;
            if (event.dataTransfer) event.dataTransfer.dropEffect = ok ? 'move' : 'none';
            this.chipDropOver = ok ? kind : null;
        },
        onChipDragLeave(event) {
            const related = event.relatedTarget;
            if (!related || !event.currentTarget.contains(related)) this.chipDropOver = null;
        },
        onChipDrop(event, kind, which) {
            event.preventDefault();
            this.chipDropOver = null;
            const payload = this._chipDropPayload(event, kind);
            if (payload === null) return;
            if (kind === 'lock') this.selectLock(which, payload);
            else this.addDep(which, payload);
        },

        // ---- Dependency input helpers (shared by new-task form & edit-modal) ----
        // `which` = 'form' | 'edit'. Deps are stored as [{id, title, done}].
        _depBucket(which) {
            return which === 'edit' ? this.editing : this.form;
        },

        _depInputProp(which) {
            return which === 'edit' ? '_depInput' : 'depInput';
        },

        // Autocomplete by title or #id. Queries the unfiltered task list via
        // /api/tasks?search= so dependencies can point anywhere, not just the
        // currently filtered/visible rows. Excludes self + already-added.
        async loadDepSuggestions(which) {
            const bucket = this._depBucket(which);
            if (!bucket) { this.depSuggest = []; return; }
            const q = (bucket[this._depInputProp(which)] || '').trim();
            if (!q) { this.depSuggest = []; return; }
            const r = await fetch('/api/tasks?search=' + encodeURIComponent(q));
            if (!r.ok) { this.depSuggest = []; return; }
            const rows = await r.json();
            const ownId = which === 'edit' && this.editing ? this.editing.id : null;
            const present = new Set((bucket.depends || []).map(d => d.id));
            this.depSuggest = rows
                .filter(t => t.id !== ownId && !present.has(t.id))
                .slice(0, 8);
        },

        addDep(which, task) {
            const bucket = this._depBucket(which);
            if (!bucket) return;
            if (!(bucket.depends || []).some(d => d.id === task.id)) {
                bucket.depends.push({ id: task.id, title: task.title, done: task.status === 'done' });
            }
            bucket[this._depInputProp(which)] = '';
            this.depSuggest = [];
        },

        removeDepFromForm(idx) {
            this.form.depends.splice(idx, 1);
        },

        removeDepFromEditing(idx) {
            if (this.editing) this.editing.depends.splice(idx, 1);
        },

        // The still-open dependencies that block this task ([] = not blocked).
        blockingDeps(task) {
            return (task.depends || []).filter(d => !d.done);
        },

        // A task is blocked while any dependency is not yet done.
        isBlocked(task) {
            return this.blockingDeps(task).length > 0;
        },

        // ---- ID copy + toast feedback ----
        // Copies the ready-to-paste Claude Code slash-command "/task #<id>"
        // so the user can hand the task off to an agent in one paste.
        // The slash-command name is hard-coded; users who installed the
        // assets with --command-name=foo need to patch this string.
        async copyId(id) {
            const text = `/task #${id}`;
            try {
                await navigator.clipboard.writeText(text);
                this.showToast(_i('copied', {text: text}), 'success');
            } catch {
                // Fallback for non-secure contexts (Clipboard API unavailable).
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                try {
                    document.execCommand('copy');
                    this.showToast(_i('copied', {text: text}), 'success');
                } catch {
                    this.showToast(_i('copy_failed'), 'danger');
                }
                document.body.removeChild(ta);
            }
        },

        // Lightweight Tabler-style toast. Self-removes after 2.5s.
        // kind: 'success' | 'danger' | 'info'
        // ``action`` (optional) turns the toast into an undo affordance:
        // ``{label, run}`` renders a button that calls ``run`` and dismisses.
        // It also stretches the timeout -- 2.5s is enough to read a
        // confirmation but not to decide whether to take an action back.
        showToast(message, kind = 'success', action = null) {
            const container = document.getElementById('toast-container');
            if (!container) return;
            const div = document.createElement('div');
            const bgMap = { danger: 'bg-danger', info: 'bg-info', success: 'bg-success' };
            const bg = bgMap[kind] || 'bg-success';
            div.className = `toast align-items-center text-white border-0 show mb-2 ${bg}`;
            div.setAttribute('role', 'status');
            div.setAttribute('aria-live', 'polite');
            div.innerHTML = `
                <div class="d-flex">
                    <div class="toast-body">${message}</div>
                    <button type="button" class="btn-close btn-close-white me-2 m-auto" aria-label="${_i('close')}"></button>
                </div>`;
            div.querySelector('.btn-close').addEventListener('click', () => div.remove());
            if (action) {
                // Built via the DOM API, not innerHTML: the label is a
                // translated string, and a toast must never be an injection
                // point for one.
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'btn btn-sm btn-white me-2 my-auto flex-shrink-0';
                btn.textContent = action.label;
                btn.addEventListener('click', () => { div.remove(); action.run(); });
                div.querySelector('.d-flex').insertBefore(btn, div.querySelector('.btn-close'));
            }
            container.appendChild(div);
            setTimeout(() => div.remove(), action ? (action.ms || 8000) : 2500);
        },

        // ---- Datetime formatting ----
        // Server stores naive UTC timestamps via SQLite's datetime('now').
        // We append 'Z' so the JS Date parses them as UTC, then render local.
        _toDate(s) {
            if (!s) return null;
            let iso = s.replace(' ', 'T');
            if (!/[zZ]|[+-]\d{2}:?\d{2}$/.test(iso)) iso += 'Z';
            return new Date(iso);
        },

        formatRelative(s) {
            const d = this._toDate(s);
            if (!d) return '';
            // BCP-47 derived from <html lang="..."> -- locale-aware "vor 2 Stunden" / "2 hours ago".
            const rtf = new Intl.RelativeTimeFormat(_locale(), { numeric: 'auto' });
            const diffMs = d - new Date();
            const diffSec = Math.round(diffMs / 1000);
            const abs = Math.abs(diffSec);
            if (abs < 60) return rtf.format(diffSec, 'second');
            if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
            if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
            if (abs < 86400 * 30) return rtf.format(Math.round(diffSec / 86400), 'day');
            if (abs < 86400 * 365) return rtf.format(Math.round(diffSec / (86400 * 30)), 'month');
            return rtf.format(Math.round(diffSec / (86400 * 365)), 'year');
        },

        formatAbsolute(s) {
            const d = this._toDate(s);
            if (!d) return '';
            return d.toLocaleString(_locale(), { dateStyle: 'medium', timeStyle: 'short' });
        },

        emptyHint() {
            if (this.hasActiveFilters) {
                return _i('empty_filtered');
            }
            if (this.tab === 'open') return _i('empty_open');
            if (this.tab === 'done') return _i('empty_done');
            return _i('empty_archive');
        },

        // ---- Tag cleanup (header action) ----
        // POSTs to /api/tags/cleanup, then refreshes the tag list and shows a toast.
        // Idempotent: clicking again on a clean DB just toasts "Keine ungenutzten Tags."
        async cleanupTags() {
            const r = await fetch('/api/tags/cleanup', { method: 'POST' });
            if (!r.ok) {
                this.showToast(_i('cleanup_failed'), 'danger');
                return;
            }
            const data = await r.json();
            const removed = data.removed || 0;
            const names = Array.isArray(data.removed_names) ? data.removed_names : [];
            if (removed === 0) {
                this.showToast(_i('cleanup_none'), 'info');
            } else {
                // Render at most 5 names, append ", +N more" tail.
                const head = names.slice(0, 5).join(', ');
                const tail = names.length > 5
                    ? _i('cleanup_more', {n: names.length - 5})
                    : '';
                this.showToast(
                    _i('cleanup_removed', {n: removed, head: head, tail: tail}),
                    'success'
                );
            }
            // Tag-list may have shrunk -> refresh sidebar feed and prune stale filter.
            await this.loadTags();
            this.pruneStaleTagFilter();
        },

        // ---- Claude run ("Run with Claude") ----
        // The run view embeds the *real* interactive `claude` TUI via xterm.js
        // over a WebSocket. The PTY process lives server-side and is persistent:
        // it keeps running when you go Back (or reload), and reattaching replays
        // the recent output to reconstruct the screen. See claude_runner.py.

        // Load the agent registry (GET /api/agents): which agents exist, whether
        // each CLI is launchable, and the resolved default agent. Non-fatal --
        // run buttons just stay hidden when nothing is available.
        async loadClaudeStatus() {
            try {
                const r = await fetch('/api/agents');
                if (!r.ok) return;
                const data = await r.json();
                this.agents = data.agents || [];
                if (data.default) this.defaultAgent = data.default;
                this.claudeAvailable = this.agents.some(a => a.available);
            } catch (_e) {
                this.claudeAvailable = false;
            }
        },

        // ---- Agent helpers (per-task icon + runnability) ----
        // The registry entry for ``key`` (or null when unknown).
        agentByKey(key) {
            return this.agents.find(a => a.key === key) || null;
        },
        // The effective agent key for a task: its own ``agent`` or the default.
        taskAgentKey(task) {
            return (task && task.agent) || this.defaultAgent;
        },
        // Whether a given agent key's CLI is currently launchable.
        agentAvailable(key) {
            const a = this.agentByKey(key);
            return !!(a && a.available);
        },
        // Whether a task can be run right now (its agent's CLI is available).
        taskRunnable(task) {
            return this.agentAvailable(this.taskAgentKey(task));
        },
        // Whether a task's stored session can be reopened: it ran once (a
        // captured session_id), its agent supports resume (Claude only, for
        // now), and that agent's CLI is launchable.
        sessionResumable(task) {
            return !!(task && task.session_id
                && this.taskAgentKey(task) === 'claude'
                && this.taskRunnable(task));
        },
        // Resume on a done task, shown in place of the run button.
        canResume(task) {
            return !!(task && task.status === 'done' && !task.draft && this.sessionResumable(task));
        },
        // Resume on an OPEN task, shown next to the run button: the run button
        // starts the task over with a fresh seed, this one continues the
        // conversation it already had. Offered while the task has no live
        // session to switch to -- a done task gets its own resume button in
        // place of the run button instead (see canResume).
        canResumeOpen(task) {
            return !!(task && task.status !== 'done' && !task.draft
                && !this.taskRunPhase(task.id)
                && this.sessionResumable(task));
        },
        // The board's resume button. An entry whose queued run ended goes
        // through the queue, so it keeps its place and loses its ended flag;
        // anything else reattaches directly, like a done task's resume.
        resumeTask(task) {
            return this.canResumeQueued(task)
                ? this.resumeQueued(task)
                : this.openClaudeResume(task);
        },
        // Resume on an ended queue entry: reopen the conversation via the
        // worker instead of starting the task over (see resumeQueued).
        canResumeQueued(item) {
            return (this.queueSkipped[item.id] || {}).reason === 'ended'
                && this.sessionResumable(item);
        },
        // Static URL of a task's agent icon (for the run button <img>).
        agentIconUrl(task) {
            const a = this.agentByKey(this.taskAgentKey(task));
            return a && a.icon ? a.icon : '';
        },
        // Datalist entries for the task form's model field: the suggestions
        // of the picked agent (or the default agent when none is picked).
        modelSuggestions(key) {
            const a = this.agentByKey(key || this.defaultAgent);
            return (a && a.model_suggestions) || [];
        },
        // Human label for an agent key (for tooltips / the picker).
        agentLabel(key) {
            const a = this.agentByKey(key);
            return a ? a.label : (key || '');
        },

        // Refresh the set of task ids with a live session (busy indicators) and
        // reconcile the run-view tab strip against it -- a tab exists for every
        // *active* session (running OR waiting for input), wherever it was
        // started (this browser, another tab, or the CLI).
        async loadClaudeSessions() {
            try {
                const r = await fetch('/api/claude/sessions');
                if (r.ok) {
                    // The poll runs every 5s and the answer is almost always
                    // identical. Reassigning the five arrays/objects below would
                    // still invalidate every per-task binding that reads them
                    // (taskRunPhase / taskProjectBusy sit on every row), so bail
                    // out on an unchanged payload instead of re-rendering the
                    // whole board for nothing.
                    // ``activity`` moves on every step of a running agent but
                    // only feeds the cards' status lines, so it is compared
                    // (and reassigned) on its own.
                    const raw = await r.text();
                    if (raw === this._sessionsRaw) return;
                    this._sessionsRaw = raw;
                    const { activity, ...d } = JSON.parse(raw);
                    const act = JSON.stringify(activity || {});
                    if (act !== this._activityRaw) {
                        this._activityRaw = act;
                        this.claudeActivity = activity || {};
                    }
                    const rest = JSON.stringify(d);
                    if (rest === this._sessionsRestRaw) return;
                    this._sessionsRestRaw = rest;
                    this.claudeSessions = d.active || [];
                    this.claudeWaiting = d.waiting || [];
                    this.claudeQuestions = d.questions || {};
                    this.claudeStartup = d.startup || {};
                    this.claudeIdle = d.idle || [];
                    this.claudeSteerable = d.steerable || [];
                    this.claudeExternal = d.external || [];
                    this.claudeSessionProjects = d.projects || {};
                    this.claudeSessionTitles = d.titles || {};
                    this._syncTabsFromSessions();
                    this._flushConvQueues();
                }
            } catch (_e) { /* leave the last known set */ }
        },

        // Mirror the live-session set into claudeTabs: add a tab for every active
        // session we don't track yet, refresh each tab's title/project/status
        // and drop tabs whose session has ended -- except the one you're viewing
        // (kept as 'exited' so you can read the final output) and a just-opened
        // tab that hasn't registered as a session yet ('connecting'). The poll
        // only calls this when the session set changed, so _applyRoute calls it
        // on every view switch too: the exited tab is dropped the moment you
        // leave it, not never.
        _syncTabsFromSessions() {
            const waiting = new Set(this.claudeWaiting);
            const active = new Set(this.claudeSessions);
            for (const id of this.claudeSessions) {
                if (!this.claudeTabs.some(t => t.taskId === id)) {
                    this.claudeTabs.push({ taskId: id, taskTitle: '', project: '', status: waiting.has(id) ? 'waiting' : 'running' });
                }
            }
            this.claudeTabs = this.claudeTabs.filter(tab => {
                if (active.has(tab.taskId)) {
                    tab.status = waiting.has(tab.taskId) ? 'waiting' : 'running';
                    // Title + project come straight from the poll, so a task
                    // renamed mid-session (placeholder -> real title) shows up
                    // on the tab within one poll interval.
                    const key = String(tab.taskId);
                    if (key in this.claudeSessionTitles) tab.taskTitle = this.claudeSessionTitles[key];
                    tab.project = this.claudeSessionProjects[key] || '';
                    return true;
                }
                if (tab.taskId === this.claudeView) { tab.status = 'exited'; return true; }
                if (tab.status === 'connecting') return true;
                this._teardownTerm(tab.taskId);
                return false;
            });
        },

        // 'waiting' (blocked on a prompt) > 'running' (live session) >
        // 'external' (a terminal session ntasker cannot attach to) > null.
        taskRunPhase(taskId) {
            if (this.claudeWaiting.includes(taskId)) return 'waiting';
            if (this.claudeSessions.includes(taskId)) return 'running';
            return this.claudeExternal.includes(taskId) ? 'external' : null;
        },

        // What a click on the task's run button does, as its label key:
        // start (no session), view (running), answer (the agent asks),
        // review (the agent handed over and waits for the sign-off),
        // external (a session outside ntasker -- not clickable).
        runButtonState(task) {
            const phase = this.taskRunPhase(task.id);
            if (!phase) return 'start';
            if (phase === 'external') return 'external';
            if (phase === 'waiting') return task.phase === 'review' ? 'review' : 'answer';
            return 'view';
        },

        // Tooltip/aria for the per-task run button. A live session means "switch
        // to it" (not "run"); an idle session blocked on a prompt keeps the
        // "waiting for input" hint; no session means "run".
        runButtonTitle(task) {
            const phase = this.taskRunPhase(task.id);
            if (phase === 'waiting' && task.phase === 'review') return _i('claude_review_hint');
            if (phase === 'waiting') return _i('claude_waiting');
            if (phase === 'external') return _i('claude_external');
            if (task.draft && !phase) return _i('draft_no_run');
            const agent = ' (' + this.agentLabel(this.taskAgentKey(task)) + ')';
            if (phase === 'running') return _i('claude_switch_session') + agent;
            // Damped task: lead with why it looks faded before the plain "run".
            if (this.taskProjectBusy(task)) {
                return _i('project_busy_hint') + '\n' + _i('claude_run') + agent;
            }
            return _i('claude_run') + agent;
        },

        // True when ``project`` already has a live session for a DIFFERENT task
        // -- two agents in one project can collide. Cross-project (null) tasks
        // never count: they share no working dir to clobber.
        _projectHasOtherSession(project, exceptTaskId) {
            if (!project) return false;
            return [...this.claudeSessions, ...this.claudeExternal].some(id =>
                id !== exceptTaskId &&
                (this.claudeSessionProjects[String(id)] || null) === project
            );
        },

        // True when this task should be visually damped: its project already has
        // a live session on a *different* task, so a run queued now waits for
        // that lane to free up. Purely advisory -- the task stays fully
        // interactive (see `.task-project-busy` in style.css); the queue worker
        // serialises the lane. Never damps the running task itself, a done
        // task, or a cross-project (null) task.
        taskProjectBusy(task) {
            if (!task || task.status === 'done') return false;
            if (this.taskRunPhase(task.id)) return false;
            return this._projectHasOtherSession(task.project, task.id);
        },

        // The tab object for the currently active run, or null.
        get activeTab() {
            return this.claudeTabs.find(t => t.taskId === this.claudeView) || null;
        },

        // ---- Hash routing (#/run/<id>) ----
        // The hash is the single source of truth for which run tab is shown, so
        // the browser Back/Forward buttons and deep links / reloads all work.
        // Navigation helpers write the hash; _applyRoute (on hashchange and at
        // boot) reconciles the on-screen view to it.
        _applyRoute() {
            const m = location.hash.match(/^#\/run\/(\d+)$/);
            if (!m) {
                this.claudeView = null;
                this._syncTabsFromSessions();   // drop the exited tab we just left
                return;
            }
            const id = parseInt(m[1], 10);
            if (this.claudeTabs.some(t => t.taskId === id)) {
                this._showTab(id);   // existing tab -> connect on demand + reveal
                this._syncTabsFromSessions();
                return;
            }
            // Deep-link / forward to a session we have no tab for yet: open it
            // (the socket reattaches the server-side PTY if one is still live).
            if (this.claudeAvailable) this._openRunById(id);
            else this.claudeView = null;
        },

        // Reveal a tab: make it active, connect its terminal if needed (a tab
        // mirrored from a background session is connected lazily on first view),
        // then fit + focus once the host is on screen.
        _showTab(id) {
            if (id !== this.claudeView) this.closeRunDiff();
            const switched = id !== this.claudeView;
            this.claudeView = id;
            this.loadRunReport();
            if (switched) this._loadConvFresh();
            else this.loadConversation();
            this.$nextTick(() => {
                this._ensureTabConnected(id);
                if (!this.runTermShown) return;
                this._fitAndSync(id);
                if (!this.runChatShown) _claudeTerms.get(id)?.term.focus();
            });
        },

        // Attach a terminal to a tab that has none yet -- reattaches the live
        // server-side PTY.
        _ensureTabConnected(id) {
            if (!_claudeTerms.has(id)) this._claudeConnect(id);
        },

        // The run button: "queue this". The queue is the only way a session
        // starts, so this appends the task to the queue (an already-queued
        // task keeps its place) and lets the worker start it -- one lane per
        // project, so a busy project makes it wait its turn. A task
        // with a live session just gets its tab. With `claude_open_terminal`
        // on, the terminal opens as soon as the session is live.
        async runNext(task) {
            const id = task.id;
            const phase = this.taskRunPhase(id);
            if (phase === 'external') return;   // nothing to attach to; button is disabled anyway
            if (task.draft && !phase) return;   // drafts are never started; button is disabled anyway
            if (phase) {
                this.activateTab(id);
                return;
            }
            try {
                const r = await fetch('/api/queue/run', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id }),
                });
                if (!r.ok) throw new Error('run failed');
                this._applyQueue(await r.json());
            } catch (_e) {
                this.showToast(_i('update_failed'), 'danger');
                return;
            }
            this.showToast(_i('queued_front', { id }), 'success');
            if (this.claudeOpenTerminal) this._openWhenLive(id);
        },

        // The resume button on an ended queue entry: the worker reopens the
        // stored session (`claude --resume`) in the entry's queue position, so
        // the run continues where it broke off instead of starting over.
        async resumeQueued(item) {
            const id = item.id;
            try {
                const r = await fetch('/api/queue/resume', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id }),
                });
                if (!r.ok) throw new Error('resume failed');
                this._queueRaw = null;   // force the next poll to re-read
                this._applyQueue(await r.json());
            } catch (_e) {
                this.showToast(_i('update_failed'), 'danger');
                return;
            }
            if (this.claudeOpenTerminal) this._openWhenLive(id);
        },

        // Untruncated title for a tooltip. A title derived from the description
        // is stored cut at a word boundary with "…" (``title_from_description``);
        // then the description's first line is the full text.
        fullTitle(task) {
            const title = task.title || '';
            if (!title.endsWith('…')) return title;
            const line = (task.description || '').trim().split('\n')[0].trim();
            return line.startsWith(title.slice(0, -1)) ? line : title;
        },

        // Whether a queue entry gets the start-now button: it waits although it
        // could run -- its project has a live or ended run, or a directory it
        // needs is held / dirty. Not for an ended entry (run again / resume),
        // an open dependency or a missing agent, and not while paused.
        // A queue entry no session has picked up yet (neither live nor ended).
        queueNotStarted(item) {
            return this.taskRunPhase(item.id) === null
                && (this.queueSkipped[item.id] || {}).reason !== 'ended';
        },

        canStartNow(item) {
            if (!this.queueEnabled || this.taskRunPhase(item.id) !== null) return false;
            const ended = t => (this.queueSkipped[t.id] || {}).reason === 'ended';
            if (ended(item) || this.isBlocked(item) || !this.taskRunnable(item)) return false;
            if (this.queueSkipped[item.id]) return true;   // lock / dirty
            if (!item.project) return false;               // no project, no lane
            return this._projectHasOtherSession(item.project, item.id)
                || this.queue.some(t => t.id !== item.id && t.project === item.project && ended(t));
        },

        // The start-now button on a waiting queue entry: the worker starts it
        // on its next tick, next to whatever occupies its lane or directories.
        async startNow(item) {
            const id = item.id;
            try {
                const r = await fetch('/api/queue/start-now', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id }),
                });
                if (!r.ok) throw new Error('start failed');
                this._queueRaw = null;   // force the next poll to re-read
                this._applyQueue(await r.json());
            } catch (_e) {
                this.showToast(_i('update_failed'), 'danger');
                return;
            }
            this.showToast(_i('queue_start_now_started', { id }), 'success');
            if (this.claudeOpenTerminal) this._openWhenLive(id);
        },

        // Poll the session list until ``id`` has a live session, then open its
        // tab. Gives up after ``timeout`` ms and stays on the board -- the
        // queue panel then shows why the task has not started (lane busy,
        // paused, blocked).
        async _openWhenLive(id, timeout = 15000) {
            const deadline = Date.now() + timeout;
            while (Date.now() < deadline) {
                await this.loadClaudeSessions();
                if (this.claudeSessions.includes(id)) {
                    this._openRunById(id);
                    return;
                }
                await new Promise(res => setTimeout(res, 1000));
            }
        },

        // Reopen a finished task's Claude session in the web terminal
        // (`claude --resume <stored id>`). The one attach that may start a
        // process: the attach carries ``resume`` so the server reopens the
        // stored id. Not a queue run -- done tasks cannot be queued.
        openClaudeResume(task) {
            const id = task.id;
            if (this.claudeTabs.some(t => t.taskId === id)) {
                this.activateTab(id);
                return;
            }
            this._addTab(id, task.title || '', task.project || '');
            this.claudeView = id;
            location.hash = '#/run/' + id;
            this._loadConvFresh();
            this.$nextTick(() => this._claudeConnect(id, true));
        },

        // Open a tab from just an id (deep link / browser-forward / reload / a
        // queued run going live). Looks up the title, then reattaches.
        async _openRunById(id) {
            if (this.claudeTabs.some(t => t.taskId === id)) {
                this.activateTab(id);
                return;
            }
            let title = '', project = '';
            try {
                const r = await fetch(`/api/tasks/${id}`);
                if (r.ok) { const t = await r.json(); title = t.title || ''; project = t.project || ''; }
            } catch (_e) { /* best-effort */ }
            this._addTab(id, title, project);
            this.claudeView = id;
            this._syncTabsFromSessions();    // drop the exited tab we just left
            location.hash = '#/run/' + id;   // record in history (idempotent _applyRoute)
            this._loadConvFresh();
            this.$nextTick(() => this._claudeConnect(id));
        },

        // Switch to an already-open tab. Goes through the hash so the switch
        // lands in browser history; if the hash already matches (no event would
        // fire) reconcile directly.
        activateTab(id) {
            if (location.hash === '#/run/' + id) {
                this._showTab(id);   // same hash -> no event would fire; reveal directly
            } else {
                location.hash = '#/run/' + id;
            }
        },

        _addTab(id, title, project = '') {
            if (this.claudeTabs.some(t => t.taskId === id)) return;
            this.claudeTabs.push({ taskId: id, taskTitle: title, project, status: 'connecting' });
        },

        // Tab label: "<project>: <title>" when the task has a project, else just
        // the title. Used for both the visible tab text and its tooltip.
        tabLabel(tab) {
            if (!tab) return '';
            return tab.project ? `${tab.project}: ${tab.taskTitle}` : tab.taskTitle;
        },

        _setTabStatus(id, status) {
            const t = this.claudeTabs.find(x => x.taskId === id);
            if (t) t.status = status;
        },

        // Create the xterm terminal + WebSocket bridge for a task's tab. Attaches
        // to the per-tab host node (#claude-term-<id>) and stores the live handles
        // in the module-level _claudeTerms map. The attach only reattaches the
        // live server-side session; ``resume`` is the one exception (reopen a
        // finished task's stored session, see openClaudeResume).
        _claudeConnect(taskId, resume = false) {
            if (_claudeTerms.has(taskId)) return;   // don't double-connect a tab
            const el = document.getElementById('claude-term-' + taskId);
            if (!el || typeof Terminal === 'undefined') {
                // Host node missing or xterm.js never loaded (CDN blocked?) --
                // without a visible terminal the only channel left is a toast.
                this.showToast(_i('claude_term_init_failed'), 'danger');
                this._setTabStatus(taskId, 'exited');
                return;
            }
            const term = new Terminal({
                cursorBlink: true,
                fontSize: 13,
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                scrollback: 8000,
                theme: { background: '#161616' },
            });
            const fit = new FitAddon.FitAddon();
            term.loadAddon(fit);
            term.open(el);
            try { fit.fit(); } catch (_e) { /* host not laid out yet */ }

            const proto = location.protocol === 'https:' ? 'wss' : 'ws';
            const ws = new WebSocket(`${proto}://${location.host}/ws/claude/${taskId}`);
            // Refit whenever the host's box changes -- window resize, report
            // pane, wrapped navbar/tab strip, ... A stale fit leaves the bottom
            // rows (and the cursor) clipped below the host with no way to
            // scroll to them. A hidden tab's host has no size: skip it, the tab
            // switch refits it.
            const ro = new ResizeObserver(() => {
                if (el.offsetHeight > 0) this._fitAndSync(taskId);
            });
            ro.observe(el);
            _claudeTerms.set(taskId, { ws, term, fit, ro });

            // Track the socket's lifecycle so onclose can tell a normal end
            // (exit/error already reported, or torn down by us) from a failure
            // that would otherwise leave a silently dead terminal.
            let opened = false, ended = false;
            ws.onopen = () => {
                opened = true;
                ws.send(JSON.stringify({ type: 'attach', resume }));
                this._fitAndSync(taskId);
                // Keep a known session's polled state: the poll below skips an
                // unchanged payload, so a waiting tab forced to 'running' here
                // would hide its open question until the session moves on.
                this._setTabStatus(taskId, this.claudeWaiting.includes(taskId) ? 'waiting' : 'running');
                this.loadClaudeSessions();
            };
            ws.onmessage = (ev) => {
                const msg = JSON.parse(ev.data);
                if (msg.type === 'output') {
                    term.write(_b64ToBytes(msg.data), () => this._watchSuggestion(taskId));
                } else if (msg.type === 'exit') {
                    ended = true;
                    this._setTabStatus(taskId, 'exited');
                    this.loadClaudeSessions();
                } else if (msg.type === 'error') {
                    ended = true;
                    term.write(`\r\n\x1b[31m[nTasker] ${msg.error}\x1b[0m\r\n`);
                    this._setTabStatus(taskId, 'exited');
                }
            };
            ws.onclose = () => {
                if (!opened) {
                    // Never connected: the tab would just show a blinking
                    // cursor forever -- say so in the terminal and as a toast.
                    try { term.write(`\r\n\x1b[31m[nTasker] ${_i('claude_connect_failed')}\x1b[0m\r\n`); } catch (_e) { /* disposed */ }
                    this.showToast(_i('claude_connect_failed'), 'danger');
                    this._setTabStatus(taskId, 'exited');
                } else if (!ended) {
                    // Dropped mid-session without an exit/error (e.g. server
                    // restart): the screen would freeze without a trace.
                    try { term.write(`\r\n\x1b[31m[nTasker] ${_i('claude_disconnected')}\x1b[0m\r\n`); } catch (_e) { /* disposed */ }
                    this._setTabStatus(taskId, 'exited');
                }
                this.loadClaudeSessions();
            };
            term.onData((data) => {
                if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'input', data }));
            });
            // Accept drag-dropped files onto the terminal like a native terminal:
            // the browser would otherwise navigate to / display the dropped image,
            // so we intercept, ship the bytes to the server, and it types the
            // saved file's path into the PTY for the agent to pick up.
            this._wireTerminalDnd(el, ws);
            // Auto-copy on selection: mimics the Linux terminal habit of
            // "select = copied". Writes to the CLIPBOARD (the X11 PRIMARY
            // selection is not reachable from browser JS), best-effort and
            // silent on failure.
            term.onSelectionChange(() => {
                const sel = term.getSelection();
                if (sel && navigator.clipboard) {
                    navigator.clipboard.writeText(sel).catch(() => { /* ignore */ });
                }
            });
            // Paste from the CLIPBOARD (needs a user gesture in Firefox, so
            // only ever called from a key/mouse handler). Bracketed paste is
            // handled by term.paste().
            const pasteClipboard = () => {
                if (!navigator.clipboard?.readText) return;
                navigator.clipboard.readText()
                    .then((text) => { if (text) term.paste(text); })
                    .catch(() => { /* permission denied / empty */ });
            };
            // Ctrl+V: xterm would send a bare ^V to the PTY (Claude Code treats
            // it as image paste). Return false WITHOUT preventDefault so the
            // browser's native paste fires a `paste` event on xterm's textarea,
            // which xterm handles via clipboardData -- no Clipboard-API
            // permission prompt (Firefox shows a "Paste" popup for readText()).
            // Ctrl+C with a selection: the selection is already copied (see
            // above), swallow it so it does not interrupt the session.
            // Shift+Enter: xterm sends a plain CR (= submit). Send ESC+CR
            // (Meta+Enter) instead, which Claude Code reads as "insert newline".
            term.attachCustomKeyEventHandler((ev) => {
                if (ev.type !== 'keydown') return true;
                if (ev.key === 'Enter' && ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
                    ev.preventDefault();
                    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'input', data: '\x1b\r' }));
                    return false;
                }
                if (!ev.ctrlKey || ev.shiftKey || ev.altKey || ev.metaKey) return true;
                if (ev.key === 'v') return false;
                if (ev.key === 'c' && term.hasSelection()) { ev.preventDefault(); return false; }
                return true;
            });
            // Middle-click pastes the CLIPBOARD, so "select + middle-click"
            // works inside ntasker although PRIMARY is out of reach.
            el.addEventListener('auxclick', (e) => {
                if (e.button !== 1) return;
                e.preventDefault();
                pasteClipboard();
            });
            // Focus once the browser has painted the just-shown terminal, so
            // keystrokes land in the PTY immediately -- but only if this tab is
            // still the active one by then.
            requestAnimationFrame(() => { if (this.claudeView === taskId && !this.runChatShown) term.focus(); });
        },

        // Wire the xterm host as a drag-drop file target. The browser's default
        // is to open/display a dropped image, so every relevant event is
        // cancelled; accepted files are base64-encoded and sent as a `file`
        // message (the server saves them and types the path into the PTY).
        _wireTerminalDnd(el, ws) {
            const cancel = (e) => { e.preventDefault(); e.stopPropagation(); };
            el.addEventListener('dragover', (e) => {
                cancel(e);
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
                el.classList.add('term-drag-over');
            });
            el.addEventListener('dragleave', (e) => {
                cancel(e);
                // Fires when moving over child nodes too; only clear when the
                // cursor actually left the host.
                if (e.target === el) el.classList.remove('term-drag-over');
            });
            el.addEventListener('drop', (e) => {
                cancel(e);
                el.classList.remove('term-drag-over');
                this._uploadToPty(e.dataTransfer ? Array.from(e.dataTransfer.files) : [], ws);
            });
            // Pasting an image: xterm's own paste handler only ever reads
            // text/plain, so the bytes would be dropped without a trace (before
            // Ctrl+V was intercepted, a bare ^V reached the PTY and the agent
            // read the image off the system clipboard itself). Capture the
            // event before xterm sees it -- it calls stopPropagation() -- and
            // route the image through the same upload as a drop. A text paste
            // is left untouched.
            el.addEventListener('paste', (e) => {
                const files = e.clipboardData
                    ? Array.from(e.clipboardData.files).filter(f => f.type.startsWith('image/'))
                    : [];
                if (!files.length) return;
                cancel(e);
                this._uploadToPty(files, ws);
            }, true);
        },

        // Ship files to the PTY: base64 each one as a `file` message; the server
        // saves it and pastes the saved path into the terminal. Oversized files
        // are refused with a toast (the server caps them too).
        _uploadToPty(files, ws) {
            const MAX = 25 * 1024 * 1024;   // keep in sync with MAX_UPLOAD_BYTES
            if (!files.length || ws.readyState !== WebSocket.OPEN) return;
            for (const file of files) {
                if (file.size > MAX) {
                    this.showToast(_i('claude_file_too_large'), 'danger');
                    continue;
                }
                const reader = new FileReader();
                reader.onload = () => {
                    // reader.result is a data: URL -> keep only the base64 tail.
                    const b64 = String(reader.result).split(',', 2)[1] || '';
                    if (b64 && ws.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify({ type: 'file', name: file.name, data: b64 }));
                    }
                };
                reader.readAsDataURL(file);
            }
        },

        // Fit a tab's terminal to its (now visible) host and tell the PTY the new
        // size. No-op for a tab whose terminal isn't built yet / is hidden.
        _fitAndSync(id) {
            const s = _claudeTerms.get(id);
            if (!s) return;
            try { s.fit.fit(); } catch (_e) { return; }
            if (s.ws.readyState === WebSocket.OPEN) {
                s.ws.send(JSON.stringify({ type: 'resize', cols: s.term.cols, rows: s.term.rows }));
            }
        },

        // Drop one tab's on-screen terminal + socket. The *server* PTY keeps
        // running, so reopening reattaches (or a stopped/exited one is reaped).
        _teardownTerm(id) {
            const s = _claudeTerms.get(id);
            if (!s) return;
            s.ro.disconnect();
            clearTimeout(s.suggestTimer);
            delete this.convSuggestions[id];
            try { s.ws.close(); } catch (_e) { /* already closing */ }
            try { s.term.dispose(); } catch (_e) { /* already disposed */ }
            _claudeTerms.delete(id);
            // Nowhere left to send its queued replies.
            (this.convQueue[id] || []).forEach(e => this._revokeFiles(e.files));
            delete this.convQueue[id];
        },

        // Drop a tab immediately (tear down its terminal + remove it) and move to
        // a neighbor or the board. Used when a session has ended (done/stop) so
        // the strip updates without waiting for the next session poll.
        _dropTab(id) {
            const idx = this.claudeTabs.findIndex(t => t.taskId === id);
            this._teardownTerm(id);
            if (idx >= 0) this.claudeTabs.splice(idx, 1);
            if (this.claudeView !== id) return;
            const next = this.claudeTabs[idx] || this.claudeTabs[idx - 1] || null;
            if (next) this.activateTab(next.taskId);
            else location.hash = '#/';
        },

        // Back to the board. Sessions + their tabs keep streaming in the
        // background; reopening any run re-shows the strip.
        backFromClaudeRun() {
            location.hash = '#/';
            this.loadClaudeSessions();
        },

        // Type a canned prompt into the active session and submit it. The Enter
        // goes out on its own tick so the agent's input line sees "text, then
        // Return" instead of one pasted block with a trailing newline.
        sendQuickPrompt(prompt, id = this.claudeView) {
            const s = _claudeTerms.get(id);
            if (!s || s.ws.readyState !== WebSocket.OPEN) return false;
            // Multi-line text goes in as a bracketed paste, so its newlines land
            // in the input line instead of each one submitting a fragment.
            const data = prompt.includes('\n') ? `\x1b[200~${prompt}\x1b[201~` : prompt;
            s.ws.send(JSON.stringify({ type: 'input', data }));
            setTimeout(() => {
                if (s.ws.readyState === WebSocket.OPEN) s.ws.send(JSON.stringify({ type: 'input', data: '\r' }));
            }, 50);
            if (id === this.claudeView && !this.runChatShown) s.term.focus();
            return true;
        },

        // ---- Conversation pane ----

        // False only once the server said the active task's agent has no
        // readable transcript -- until then the pane is assumed to work.
        get runConvSupported() {
            return !(this.conv && this.conv.taskId === this.claudeView && this.conv.supported === false);
        },

        // The active tab's view: 'chat', 'split' or 'terminal' -- the terminal
        // alone when the agent has no transcript.
        get runMode() {
            if (!this.runConvSupported) return 'terminal';
            return this.runModes[this.claudeView] || RUN_MODE_DEFAULT;
        },

        // The active tab shows the conversation (alone or beside the terminal).
        get runChatShown() {
            return this.claudeView !== null && this.runMode !== 'terminal';
        },

        // The terminal sits in a pane beside the conversation.
        get runSplitShown() {
            return this.claudeView !== null && this.runMode === 'split' && !this.runDiffOpen;
        },

        // The active tab's terminal is on screen (alone or in the split pane).
        get runTermShown() {
            return this.claudeView !== null && this.runMode !== 'chat' && !this.runDiffOpen;
        },

        // Which view the run page's segmented control marks active.
        get runView() {
            return this.runDiffOpen ? 'diff' : this.runMode;
        },

        // Switch the active tab between conversation, split and terminal. A
        // terminal that was hidden (no size) refits once it is on screen; it
        // takes the focus only when shown alone (the pane has its reply box).
        // The choice is remembered per task across reloads (see _saveRunModes).
        setRunMode(mode) {
            const id = this.claudeView;
            if (id === null) return;
            this.runModes[id] = mode;
            this._saveRunModes();
            this.closeRunDiff();   // the Diff page covers both -- the switch must show something
            if (mode !== 'terminal') { this.loadConversation(true); this.focusConvReply(); }
            if (mode === 'chat') return;
            this.$nextTick(() => {
                this._ensureTabConnected(id);
                this._fitAndSync(id);
                const s = _claudeTerms.get(id);
                if (!s) return;
                s.term.refresh(0, s.term.rows - 1);
                if (mode === 'terminal') s.term.focus();
            });
        },

        // The segmented control: conversation, terminal or diff.
        showRunView(view) {
            if (view === 'diff') {
                if (!this.runDiffOpen) this.toggleRunDiff();
                return;
            }
            this.setRunMode(view);
        },

        // Persist runModes, keeping only the most recent entries so the key
        // does not grow with every task ever opened.
        _saveRunModes() {
            const entries = Object.entries(this.runModes).slice(-RUN_MODES_KEEP);
            this.runModes = Object.fromEntries(entries);
            try { localStorage.setItem(LS_KEY_RUN_MODES, JSON.stringify(this.runModes)); } catch (_e) { /* private mode */ }
        },

        // A tab was just opened / switched to: drop the previous tab's
        // conversation and load this one's (and make sure the poll runs).
        // The report pane follows the same tab, so its task is reloaded too.
        _loadConvFresh() {
            this.loadRunReport();
            this.focusConvReply();
            this.conv = null;
            this.convTurns = [];
            this.convUsage = null;
            this.convContext = null;
            this.convBlocker = null;
            this.loadConversation(true);
            this._ensureConvPoll();
        },

        // Poll the transcript while the pane is on screen. One timer for the
        // page; a tick is a no-op while no conversation is shown.
        _ensureConvPoll() {
            if (this._convTimer) return;
            this._convTimer = setInterval(() => {
                if (!this.runChatShown || this.runDiffOpen || document.hidden) return;
                this.loadConversation();
                // A call without a result may be a permission prompt: poll the
                // session state at this pace too, so its card shows up quickly
                // (the board's own session poll runs every 5 s).
                const last = this.convTurns[this.convTurns.length - 1];
                if ((last && last.pending) || this.convPrompt) this.loadClaudeSessions();
            }, 2500);
        },

        // Fetch the active run's conversation. Skips the re-render when the
        // transcript did not change; rendered HTML is reused per unchanged text
        // (marked + DOMPurify are not free, and a live run grows every poll).
        async loadConversation(force = false) {
            const id = this.claudeView;
            if (id === null) return;
            let d;
            try {
                const r = await fetch(`/api/tasks/${id}/conversation`);
                // No task behind the tab (the queue planner's session): the
                // terminal is all there is.
                d = r.ok ? await r.json() : { supported: false, available: false, turns: [], usage: null, updated: null };
            } catch (_e) { return; }
            if (this.claudeView !== id) return;   // switched tabs meanwhile
            const same = this.conv && this.conv.taskId === id && this.conv.updated === d.updated;
            this.conv = { taskId: id, supported: d.supported, available: d.available, updated: d.updated };
            // Its resume time can change without the transcript changing.
            this.convBlocker = d.blocker || null;
            if (same && !force) return;
            const prev = this.convTurns;
            const body = this.$refs.convBody;
            const atBottom = !body || !prev.length
                || body.scrollHeight - body.scrollTop - body.clientHeight < 80;
            this.convUsage = d.usage || null;
            this.convContext = d.context || null;
            this.convTurns = (d.turns || []).map((t, i) => {
                const old = prev[i];
                const html = (text, oldText, oldHtml) => (old && oldText === text ? oldHtml : renderConvMarkdown(text || ''));
                const edited = [...new Set(t.tools.filter(x => x.kind === 'edit' && x.file).map(x => x.file))];
                // The agent's questions with what was answered. An unanswered
                // one in the running turn is the open question (its own card).
                const decisions = t.tools.filter(x => x.kind === 'ask' && x.questions && x.questions.length
                    && (x.answers || t.done));
                return {
                    ...t,
                    preview: _convPreview(t.prompt),
                    answerPreview: _convPreview(t.answer || t.progress[t.progress.length - 1] || ''),
                    promptHtml: html(t.prompt, old && old.prompt, old && old.promptHtml),
                    answerHtml: html(t.answer, old && old.answer, old && old.answerHtml),
                    progressHtml: t.progress.map((p, j) => (old && old.progress[j] === p ? old.progressHtml[j] : renderConvMarkdown(p))),
                    kinds: this._stepKinds(t.tools),
                    editedFiles: edited,
                    decisions,
                    // A subagent's report is Markdown (and folded away).
                    injected: (t.injected || []).map((x, k) => (x.handback
                        ? { ...x, html: html(x.text, old && old.injected[k] && old.injected[k].text,
                                             old && old.injected[k] && old.injected[k].html) }
                        : x)),
                    // A Claude peer is addressed by its socket; the server names the known ones.
                    sent: (t.sent || []).map(m => ({ ...m, toLabel: (d.peer_names || {})[m.to] || m.to })),
                };
            });
            this._pruneSentQueued(id);
            if (atBottom) {
                this.$nextTick(() => {
                    const el = this.$refs.convBody;
                    if (el) el.scrollTop = el.scrollHeight;
                });
            }
        },

        // Step summary of one turn: ``[{kind, label, title}]`` in a fixed
        // order, e.g. "12 read · 5 edited · 30 commands".
        _stepKinds(tools) {
            const counts = {};
            for (const t of tools) counts[t.kind] = (counts[t.kind] || 0) + 1;
            return CONV_KINDS.filter(k => counts[k]).map(k => ({
                kind: k,
                label: _i('conv_kind_' + k, { n: counts[k] }),
                title: [...new Set(tools.filter(t => t.kind === k).map(t => this.toolName(t.name)))].join(', '),
            }));
        },

        kindIcon(kind) {
            return CONV_KIND_ICONS[kind] || 'ti-tool';
        },

        // "mcp__playwright__browser_click" -> "playwright · browser_click".
        toolName(name) {
            const m = /^mcp__(.+?)__(.+)$/.exec(name || '');
            return m ? `${m[1]} · ${m[2]}` : (name || '?');
        },

        baseName(path) {
            return (path || '').split('/').pop();
        },

        // One line about what an agent is doing -- the live status under the
        // conversation and the status line on a running task's card.
        activityText(a) {
            if (!a) return '';
            if (a.text) return a.text;
            const what = a.kind === 'edit' || a.kind === 'read' ? this.baseName(a.file || a.detail) : a.detail;
            const key = 'conv_doing_' + (CONV_KIND_ICONS[a.kind] ? a.kind : 'other');
            return _i(key, { what: what || '', tool: this.toolName(a.name) }).replace(/:\s*$/, '');
        },

        // The live status line: the pending (running) call, else the last one.
        get convActivity() {
            const last = this.convTurns[this.convTurns.length - 1];
            if (!last || last.done) return '';
            const call = last.pending || last.tools[last.tools.length - 1];
            if (call) return this.activityText(call);
            const note = last.progress[last.progress.length - 1];
            return note ? _convPreview(note) : '';
        },

        // The blocker card: what happened, and what gets the session going again.
        blockerKind(b) {
            return b && ['limit', 'auth', 'billing'].includes(b.kind) ? b.kind : 'error';
        },

        blockerIcon(b) {
            return { limit: 'ti-hourglass-high', auth: 'ti-lock', billing: 'ti-credit-card-off' }[this.blockerKind(b)]
                || 'ti-plug-connected-x';
        },

        // What the waiting session is blocked on: a startup dialog (folder
        // trust, external imports), the question its hook reported, else the
        // unresolved tool call of the last turn.
        get convPending() {
            const tab = this.activeTab;
            if (!tab || tab.status !== 'waiting') return null;
            const startup = this.claudeStartup[String(tab.taskId)];
            if (startup) return startup;
            const q = this.claudeQuestions[String(tab.taskId)];
            if (q) return { id: q.id, name: 'AskUserQuestion', kind: 'ask', questions: q.questions };
            const last = this.convTurns[this.convTurns.length - 1];
            return last && last.pending ? last.pending : null;
        },

        // What the waiting session asks for: 'trust' / 'imports' (a startup
        // dialog), 'ask' (a question), 'permission' (a tool call to approve)
        // or null (just its turn is over, or the question was just answered
        // here).
        get convPrompt() {
            const p = this.convPending;
            if (!p) return null;
            if (p.kind === 'trust' || p.kind === 'imports') return 'startup';
            if (p.kind === 'ask') {
                if (!p.questions || !p.questions.length || (p.id && p.id === this.convAnswered)) return null;
                return 'ask';
            }
            return 'permission';
        },

        // Answer the permission dialog in the terminal: Enter picks the
        // highlighted "Yes", Esc is Claude Code's "No".
        answerPermission(allow) {
            this._sendKeys(allow ? '\r' : '\x1b');
        },

        // Answer a startup dialog: "No" is highlighted, so Enter declines and
        // Down + Enter accepts. Keys go one at a time so the dialog keeps up.
        async answerStartup(yes) {
            if (yes) {
                if (!this._sendRaw('\x1b[B')) return;
                await new Promise(resolve => setTimeout(resolve, 150));
            }
            this._sendKeys('\r');
        },

        // ---- Answering the agent's question (AskUserQuestion) ----
        // The draft for the open question ``p``; a different question (or
        // task) starts a blank one and brings its card into view.
        ensureAnswerDraft(p) {
            const key = `${this.claudeView}:${p.id || ''}:${p.questions.length}`;
            if (this.convAnswerDraft.key === key) return;
            this.convAnswerDraft = { key, picks: p.questions.map(() => []), text: p.questions.map(() => ''), other: p.questions.map(() => false) };
            this.$nextTick(() => {
                const el = this.$refs.convBody;
                if (el) el.scrollTop = el.scrollHeight;
            });
        },

        answerPicked(qi, oi) {
            return (this.convAnswerDraft.picks[qi] || []).includes(oi);
        },

        // The free-text row is part of the answer: picked, or typed into.
        answerOther(qi) {
            return !!this.convAnswerDraft.other[qi] || !!(this.convAnswerDraft.text[qi] || '').trim();
        },

        // Click on the free-text row: its input takes the focus. A click
        // beside the input of a multi-select's picked row unpicks it.
        pickOther(qi, el, event) {
            const input = el.querySelector('input');
            if (this.convPending?.questions[qi]?.multi && event.target !== input && this.answerOther(qi)) {
                this.convAnswerDraft.other[qi] = false;
                this.convAnswerDraft.text[qi] = '';
                return;
            }
            this.typeOther(qi);
            input.focus();
        },

        // The free-text answer replaces a single-select's pick; a
        // multi-select keeps its picks next to it, as in the terminal.
        typeOther(qi) {
            this.convAnswerDraft.other[qi] = true;
            if (!this.convPending?.questions[qi]?.multi) this.convAnswerDraft.picks[qi] = [];
        },

        // Pick an option: a multi-select toggles it, a single-select replaces
        // the pick and drops the free-text answer. The only question of a
        // single-select dialog is answered by the click itself, as in the
        // terminal.
        pickAnswer(qi, oi) {
            const p = this.convPending;
            if (!p || !p.questions[qi]) return;
            const q = p.questions[qi];
            const picks = this.convAnswerDraft.picks[qi] || [];
            if (q.multi) {
                this.convAnswerDraft.picks[qi] = picks.includes(oi) ? picks.filter(x => x !== oi) : [...picks, oi].sort();
                return;
            }
            this.convAnswerDraft.other[qi] = false;
            this.convAnswerDraft.text[qi] = '';
            this.convAnswerDraft.picks[qi] = [oi];
            if (p.questions.length === 1) this.submitAnswers();
        },

        // Every question has a pick or a typed answer.
        answersReady() {
            const p = this.convPending;
            if (!p || p.kind !== 'ask') return false;
            return p.questions.every((_q, qi) => (this.convAnswerDraft.text[qi] || '').trim()
                || (this.convAnswerDraft.picks[qi] || []).length);
        },

        // Answer the dialog in the terminal key by key, the way Claude Code's
        // dialog takes it: a digit picks an option (and moves on to the next
        // question), "Type something" is the digit after the options
        // followed by the text and Enter. A multi-select toggles its options
        // by digit (the cursor stays on the first row), types its free text
        // with the cursor moved down onto the "Type something" row (a digit
        // typed elsewhere would toggle an option) and moves on with Enter on
        // "Next", the row below it. A single-select-only dialog with one
        // question is done with the digit; anything else ends on a review
        // page that Enter submits. Keys go one at a time so the dialog keeps
        // up.
        async submitAnswers() {
            const p = this.convPending;
            if (!p || p.kind !== 'ask' || !this.answersReady()) return;
            const draft = this.convAnswerDraft;
            const keys = [];
            const down = '\x1b[B';
            let review = p.questions.length > 1;
            p.questions.forEach((q, qi) => {
                const text = (draft.text[qi] || '').trim();
                const picks = draft.picks[qi] || [];
                if (q.multi) {
                    keys.push(...picks.map(oi => String(oi + 1)), ...Array(q.options.length).fill(down));
                    if (text) keys.push(text);
                    keys.push(down, '\r');
                } else if (text) keys.push(String(q.options.length + 1), text, '\r');
                else keys.push(String(picks[0] + 1));
                review = review || q.multi || !!text;
            });
            if (review) keys.push('\r');
            this.convAnswered = p.id || null;
            for (const k of keys) {
                if (!this._sendRaw(k)) break;
                await new Promise(resolve => setTimeout(resolve, 120));
            }
            setTimeout(() => this.loadClaudeSessions(), 400);
        },

        // Interrupt the running turn: Esc into the terminal, as Claude Code's
        // TUI takes it.
        interruptAgent() {
            this._sendKeys('\x1b');
        },

        // Esc anywhere on the run page while the conversation is shown
        // interrupts the agent -- unless the terminal has the focus (it sends
        // its own Esc), a modal is open or something else took the key.
        onConvEscape(event) {
            if (event.defaultPrevented || this.planMode) return;
            const status = this.activeTab?.status;
            if (status !== 'running' && status !== 'waiting') return;
            if (event.target instanceof Element && event.target.closest('.xterm')) return;
            if ([...document.querySelectorAll('.modal')].some(m => m.offsetWidth > 0)) return;
            this.interruptAgent();
        },

        _sendRaw(data) {
            const s = _claudeTerms.get(this.claudeView);
            if (!s || s.ws.readyState !== WebSocket.OPEN) return false;
            if (data) s.ws.send(JSON.stringify({ type: 'input', data }));
            return true;
        },

        _sendKeys(data) {
            if (this._sendRaw(data)) setTimeout(() => this.loadClaudeSessions(), 400);
        },

        // An answered question in the history: which options were picked
        // (by label) and what was typed instead, or null when it was not
        // answered. Claude Code joins a multi-select's picks with ", ".
        decisionAnswer(dec, q) {
            const a = dec.answers && dec.answers[q.question];
            if (a == null) return null;
            const labels = new Set(q.options.map(o => o.label));
            const parts = q.multi ? a.split(', ') : [a];
            const picked = parts.filter(x => labels.has(x));
            return { picked, text: parts.filter(x => !labels.has(x)).join(', ') };
        },

        decisionPicked(dec, q, label) {
            const a = this.decisionAnswer(dec, q);
            return !!a && a.picked.includes(label);
        },

        decisionText(dec, q) {
            const a = this.decisionAnswer(dec, q);
            return a ? a.text : '';
        },

        // An edited file's link in the step summary: open the Diff on it when
        // the file is part of the run's change set. A file outside the held
        // repos (a generated report, an .xlsx in the documents folder) has no
        // diff -- it opens in the workspace file viewer instead, authorised
        // by the run's transcript (see wsRunFilePreview).
        async openDiffFile(file) {
            const id = this.claudeView;
            let data = null;
            try {
                const r = await fetch(`/api/tasks/${id}/diff`);
                if (r.ok) data = await r.json();
            } catch (_e) { /* treated as "not in the diff" */ }
            if (this.claudeView !== id) return;
            const match = (x) => file === x.path || file.endsWith(`/${x.dir}/${x.path}`);
            const inDiff = !!(data && data.files.some(match));
            if (!inDiff && typeof this.wsRunFilePreview === 'function') {
                this.wsRunFilePreview(id, file);
                return;
            }
            // Show the change set just fetched -- no second request.
            this.runDiffOpen = true;
            this.diff = data || { git: false, files: [] };
            const f = this.diff.files.find(match);
            this.diffSelected = f ? this.diffKey(f) : (this.diff.files.length ? this.diffKey(this.diff.files[0]) : null);
        },

        // Clicks in the conversation: a Markdown link to a local file
        // (``/Users/…/report.md``, ``~/…``, ``file://…``) would navigate the
        // page to a 404 -- open it like an edited-file link instead.
        convLinkClick(event) {
            const btn = event.target.closest && event.target.closest('[data-conv-code]');
            if (btn) {
                event.preventDefault();
                const code = btn.closest('.conv-code')?.querySelector('code, pre');
                const text = code ? code.textContent.replace(/\n$/, '') : '';
                if (btn.dataset.convCode === 'run') this.runConvCommand(text);
                else this.copyConvCode(text);
                return;
            }
            const a = event.target.closest && event.target.closest('a[href]');
            if (!a || a.classList.contains('claude-conv-file')) return;
            const path = _localFilePath(a.getAttribute('href'));
            if (!path) return;
            event.preventDefault();
            this.openDiffFile(path);
        },

        fmtTokens(n) {
            return _fmtTokens(n);
        },

        // Answer-header badge: fresh input (incl. cache writes) first, the
        // cheap cache reads apart -- output has no cache share.
        tokensBadge(u) {
            if (!u) return '';
            const args = { input: this.fmtTokens(u.input - u.cache_read), cached: this.fmtTokens(u.cache_read), output: this.fmtTokens(u.output) };
            return _i(u.cache_read ? 'conv_tokens_badge' : 'conv_tokens_badge_nocache', args);
        },

        // The session's context fill, shown like the Claude Code statusline
        // ("ctx 40%/200k"): green, yellow from 50 %, red from 80 %.
        contextBadge(c) {
            const pct = Math.round(c.used / c.limit * 100);
            const cls = pct >= 80 ? 'bg-red-lt' : pct >= 50 ? 'bg-yellow-lt' : 'bg-green-lt';
            const limit = this.fmtTokens(c.limit);
            return {
                cls,
                text: _i('conv_context_badge', { pct, limit }),
                title: _i('conv_context_hint', { used: this.fmtTokens(c.used), limit }),
            };
        },

        tokensHint(u) {
            if (!u) return '';
            const share = u.input ? u.cache_read / u.input : 0;
            return _i('conv_tokens_hint', { input: this.fmtTokens(u.input), cached: _pctFmt.format(share), output: this.fmtTokens(u.output) });
        },

        // The active run's task record (title, project, tags ...) -- the
        // task card of the queue seed and the report card.
        get runTask() {
            return this.runReportTask && this.runReportTask.id === this.claudeView ? this.runReportTask : null;
        },

        priorityBadgeClass(p) {
            return { critical: 'bg-danger text-white', high: 'bg-orange-lt', low: 'bg-azure-lt' }[p] || 'bg-secondary-lt';
        },

        priorityLabel(p) {
            return p ? _i('priority_' + p) : '';
        },

        // The status line on a running task's card (board + list).
        taskActivity(taskId) {
            if (!this.claudeSessions.includes(taskId)) return '';
            return this.activityText(this.claudeActivity[String(taskId)]);
        },

        // Whether a turn's prompt ('p') or answer ('a') is expanded. Default:
        // the latest turn is open, and so is the very first prompt (the task);
        // a user toggle wins.
        convIsOpen(i, kind) {
            const key = `${this.claudeView}:${i}:${kind}`;
            if (key in this.convOpen) return this.convOpen[key];
            const last = this.convTurns.length - 1;
            return i === last || (kind === 'p' && i === 0);
        },

        toggleConv(i, kind) {
            this.convOpen[`${this.claudeView}:${i}:${kind}`] = !this.convIsOpen(i, kind);
        },

        setAllConvOpen(open) {
            this.convTurns.forEach((_t, i) => {
                this.convOpen[`${this.claudeView}:${i}:p`] = open;
                this.convOpen[`${this.claudeView}:${i}:a`] = open;
            });
        },

        // Copy button on a code block in the conversation. The toast names no
        // code: its message is HTML, and the code is the agent's text.
        async copyConvCode(text) {
            try {
                await navigator.clipboard.writeText(text);
                this.showToast(_i('conv_code_copied'), 'success');
            } catch {
                // Fallback for non-secure contexts (Clipboard API unavailable).
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                let ok = false;
                try { ok = document.execCommand('copy'); } catch { /* ignore */ }
                document.body.removeChild(ta);
                this.showToast(_i(ok ? 'conv_code_copied' : 'copy_failed'), ok ? 'success' : 'danger');
            }
        },

        // Run button on a "!" code block: types it into the live session.
        // The "!" goes first on its own -- it switches Claude Code's input to
        // shell mode -- then the command and Enter. Only at the end of a turn:
        // mid-turn or in a dialog the keys would answer something else (an
        // Enter would confirm a permission prompt).
        runConvCommand(text) {
            const id = this.claudeView;
            const s = _claudeTerms.get(id);
            const cmd = text.trim().replace(/^!\s*/, '');
            if (!cmd) return;
            if (!s || s.ws.readyState !== WebSocket.OPEN) {
                this.showToast(_i('conv_code_run_offline'), 'danger');
                return;
            }
            if (!this.claudeIdle.includes(id)) {
                this.showToast(_i('conv_code_run_busy'), 'danger');
                return;
            }
            s.ws.send(JSON.stringify({ type: 'input', data: '!' }));
            setTimeout(() => {
                if (this.sendQuickPrompt(cmd, id)) this.showToast(_i('conv_code_run_sent'), 'info');
            }, 80);
        },

        // Re-read a session's suggested prompt once its output settles: the TUI
        // repaints in many small writes (spinner, status line), so the screen
        // is read only after a short quiet spell.
        _watchSuggestion(taskId) {
            const s = _claudeTerms.get(taskId);
            if (!s) return;
            clearTimeout(s.suggestTimer);
            s.suggestTimer = setTimeout(() => {
                if (_claudeTerms.get(taskId) !== s) return;
                let text = '';
                try { text = _termSuggestion(s.term); } catch (_e) { /* disposed */ }
                if ((this.convSuggestions[taskId] || '') !== text) this.convSuggestions[taskId] = text;
            }, 250);
        },

        // The active session's suggested next prompt, or ''.
        get convSuggestion() {
            return (this.claudeView !== null && this.convSuggestions[this.claudeView]) || '';
        },

        // Tab in the empty reply box takes the suggestion, like Tab in the
        // terminal. Otherwise Tab keeps moving the focus.
        acceptConvSuggestion(ev) {
            if (this.convReply || !this.convSuggestion || ev.shiftKey) return;
            ev.preventDefault();
            this.convReply = this.convSuggestion;
        },

        // The pane's reply box: typed into the live session like a quick prompt.
        // Unless the turn is over (agent working, a dialog open, replies
        // already waiting) it joins the task's queue instead -- typed in
        // mid-turn, Claude Code would hand it to the agent at its next step,
        // and a dialog would take it as its answer.
        async sendConvReply(fresh = false) {
            const id = this.claudeView;
            const files = this.convFiles;
            const refs = this.convRefs;
            if (!this.convReply.trim() && !files.length && !refs.length) return;
            const brief = refs.length && typeof this.convRefsBrief === 'function'
                ? await this.convRefsBrief(id, refs) : '';
            if (brief === null || this.claudeView !== id) return;   // brief failed (toasted) / tab switched
            const text = [this.convReply.trim(), brief].filter(Boolean).join('\n\n');
            this.convSuggestions[id] = '';   // answered -- the next turn brings a new one
            const queue = this.convQueue[id] || [];
            if (queue.some(e => !e.sent) || !this._takesReply(id, fresh)) {
                this.convQueue[id] = [...queue, { key: ++_convQueueSeq, text, files, fresh, sent: false }];
                this.convReply = '';
                this.convFiles = [];   // the entry owns the object URLs now
                this.convRefs = [];
                this._flushConvQueues();
                return;
            }
            if (await this._sendReply(id, { text, files, fresh })) {
                this.convReply = '';
                this.convRefs = [];
                this.clearConvFiles();
            }
        },

        // Type one reply into a task's session. Files go first: each is
        // shipped like a file dropped onto the terminal (the server saves it
        // and types its path into the input line), then the text follows and
        // Enter submits both together. `fresh`: the Send button's "fresh
        // context" option -- a `/clear` goes in first, the reply follows into
        // the new context once it has settled. False when the session is gone.
        async _sendReply(id, { text, files, fresh }) {
            const s = _claudeTerms.get(id);
            if (!s || s.ws.readyState !== WebSocket.OPEN) return false;
            if (fresh) {
                this.sendQuickPrompt('/clear', id);
                await new Promise(resolve => setTimeout(resolve, CLEAR_SETTLE_MS));
                if (s.ws.readyState !== WebSocket.OPEN) return false;
            }
            if (files.length) {
                const payloads = await Promise.all(files.map(f => _fileToBase64(f.file)));
                if (s.ws.readyState !== WebSocket.OPEN) return false;
                files.forEach((f, i) => {
                    s.ws.send(JSON.stringify({ type: 'file', name: f.file.name || 'image.png', data: payloads[i] }));
                });
            }
            if (!this.sendQuickPrompt(text, id)) return false;
            // Pick up the busy state soon, so a quick second reply queues.
            setTimeout(() => this.loadClaudeSessions(), 400);
            return true;
        },

        // The active tab's queued replies.
        get convQueueActive() {
            return this.convQueue[this.claudeView] || [];
        },

        // Whether a session takes a reply now: at the end of its turn, or
        // mid-turn while it works (not in a dialog the text would answer).
        // A "fresh context" reply types a /clear first -- only between turns.
        _takesReply(id, fresh) {
            return this.claudeIdle.includes(id) || (!fresh && this.claudeSteerable.includes(id));
        },

        // Send the next queued reply of every session that takes one: a
        // working one gets it at once (it reaches the agent at its next
        // step), an idle one gets one per turn, the rest wait for the next.
        // A handed-over entry stays listed until the conversation shows it.
        // Runs on each session poll that changed something.
        _flushConvQueues() {
            const now = Date.now();
            for (const id of new Set([...this.claudeIdle, ...this.claudeSteerable])) {
                if (!this.convQueue[id]?.length) continue;
                const idle = this.claudeIdle.includes(id);
                // Handed over, yet the turn ended: it went in, whatever the
                // transcript shows.
                if (idle) this.convQueue[id] = this.convQueue[id].filter(e => !e.sent);
                const next = this.convQueue[id].find(e => !e.sent);
                if (!next || !this._takesReply(id, next.fresh)) continue;
                if (idle) {
                    if (now - (this._convQueueSentAt[id] || 0) < QUEUE_RESEND_MS) continue;
                    this._convQueueSentAt[id] = now;
                }
                next.sent = true;
                this._sendReply(id, next).then(ok => {
                    if (ok) this._revokeFiles(next.files);
                    else next.sent = false;
                });
            }
        },

        // "Send now": type a queued reply in at once. Claude Code hands it to
        // the agent at its next step, inside the running turn (as when typed
        // into the terminal); it stays listed as handed over until the
        // conversation shows it.
        async sendQueuedNow(key) {
            const id = this.claudeView;
            const entry = (this.convQueue[id] || []).find(e => e.key === key);
            if (!entry || entry.sent) return;
            entry.sent = true;
            if (await this._sendReply(id, entry)) this._revokeFiles(entry.files);
            else entry.sent = false;
        },

        removeQueued(key) {
            const id = this.claudeView;
            const queue = this.convQueue[id] || [];
            const entry = queue.find(e => e.key === key);
            if (entry) this._revokeFiles(entry.files);
            this.convQueue[id] = queue.filter(e => e.key !== key);
        },

        // Drop the handed-over replies the conversation shows by now -- as a
        // prompt or as taken in mid-turn. (Text only: an image arrives as its
        // path in front of the text.)
        _pruneSentQueued(id) {
            const queue = this.convQueue[id];
            if (!queue || !queue.some(e => e.sent)) return;
            const seen = this.convTurns.flatMap(t => [t.prompt || '', ...(t.injected || []).map(x => x.text)]);
            this.convQueue[id] = queue.filter(e => !e.sent || !seen.some(x => x.includes(e.text)));
        },

        _revokeFiles(files) {
            files.forEach(f => f.url && URL.revokeObjectURL(f.url));
        },

        // Queue pasted / dropped files below the reply box -- images as
        // thumbnails, anything else (a PDF ...) as a chip. Oversized ones are
        // refused with a toast.
        addConvFiles(files) {
            const MAX = 25 * 1024 * 1024;   // keep in sync with MAX_UPLOAD_BYTES
            for (const file of files) {
                if (file.size > MAX) {
                    this.showToast(_i('claude_file_too_large'), 'danger');
                    continue;
                }
                const url = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
                this.convFiles.push({ file, url });
            }
        },

        removeConvFile(i) {
            this._revokeFiles(this.convFiles.splice(i, 1));
        },

        clearConvFiles() {
            this._revokeFiles(this.convFiles);
            this.convFiles = [];
        },

        // Ctrl+V in the reply box: take the clipboard's files; a text paste
        // is left to the textarea.
        onConvPaste(e) {
            const files = e.clipboardData ? Array.from(e.clipboardData.files) : [];
            if (!files.length) return;
            e.preventDefault();
            this.addConvFiles(files);
        },

        onConvDrop(e) {
            this.convDragOver = false;
            this.addConvFiles(e.dataTransfer ? Array.from(e.dataTransfer.files) : []);
        },

        // Put the cursor into the conversation's reply box -- when the pane
        // opens and after each button in it, so typing goes on right away.
        // A no-op while the box is not on screen (terminal or diff shown).
        focusConvReply() {
            this.$nextTick(() => {
                const el = this.$refs.convReplyBox;
                if (el && el.isConnected && el.offsetParent !== null) el.focus({ preventScroll: true });
            });
        },

        // Grow the reply box with its text (up to the CSS max-height), so a
        // pasted or dictated block shows instead of scrolling out of view.
        fitConvReply() {
            const el = this.$refs.convReplyBox;
            if (!el) return;
            el.style.height = 'auto';
            if (this.convReply) el.style.height = `${el.scrollHeight + 2}px`;
        },

        // Ask the server to terminate the active session (kills the process group).
        stopClaudeRun() {
            const s = _claudeTerms.get(this.claudeView);
            if (s && s.ws.readyState === WebSocket.OPEN) s.ws.send(JSON.stringify({ type: 'stop' }));
        },

        // Whether the active run has a report to show in the side pane.
        get runReportAvailable() {
            return !!(this.reportsEnabled && this.runReportTask && this.runReportTask.id === this.claudeView && this.runReportTask.report);
        },

        get runReportShown() {
            return this.runReportOpen && this.runReportAvailable;
        },

        // Fetch the active run's task for the report pane. The task may be
        // filtered out of ``tasks`` (project filter, status tab), so it is read
        // directly. The rendered HTML is cached per report text: Alpine
        // re-evaluates bindings often, and marked + DOMPurify are not free.
        async loadRunReport() {
            const id = this.claudeView;
            if (id === null) return;
            let task;
            try {
                const r = await fetch(`/api/tasks/${id}`);
                if (!r.ok) return;
                task = await r.json();
            } catch (_e) { return; }
            if (this.claudeView !== id) return;   // switched tabs meanwhile
            const prev = this.runReportTask;
            const changed = !prev || prev.id !== task.id || prev.report !== task.report;
            const rewritten = !!(prev && prev.id === task.id && prev.report !== task.report && task.report);
            this.runReportTask = {
                id: task.id, report: task.report, report_at: task.report_at,
                title: task.title, project: task.project, priority: task.priority,
                tags: task.tags || [], phase: task.phase, status: task.status,
                followups: task.followups || [],
            };
            if (changed) this.runReportHtml = renderMarkdown(task.report || '');
            // A report written or rewritten while the tab is open opens beside
            // the conversation; switching to a tab keeps the user's toggle, and
            // closing the pane sticks until the report changes again.
            if (rewritten && this.runChatShown) this.runReportOpen = true;
        },

        get runReportWhen() {
            return this.runReportAvailable ? this.formatAbsolute(this.runReportTask.report_at) : '';
        },

        // The user asked for more after the report was written and the agent
        // has not rewritten it since: the pane shows an outdated state.
        get runReportStale() {
            if (!this.runReportAvailable) return false;
            const written = this._toDate(this.runReportTask.report_at);
            const last = this.convTurns[this.convTurns.length - 1];
            const asked = last && this._toDate(last.prompt_at);
            return !!(written && asked && asked > written);
        },

        // The stale banner's button: ask the agent in the live session to
        // rewrite the report; the poll picks the new one up.
        requestReportRewrite() {
            this.sendQuickPrompt(_i('conv_report_rewrite_prompt', { id: this.claudeView }));
        },

        // The report button: split the tab (terminal left, report right).
        // The terminal refits once the pane has been laid out.
        toggleRunReport() {
            this.runReportOpen = !this.runReportOpen;
            this.$nextTick(() => this._fitAndSync(this.claudeView));
        },

        // The diff button: swap the terminal for the run's change set (and
        // back). Opening always refetches -- the agent keeps editing.
        toggleRunDiff() {
            if (this.runDiffOpen) {
                this.closeRunDiff();
                this.$nextTick(() => this._fitAndSync(this.claudeView));
                return;
            }
            this.runDiffOpen = true;
            this.loadDiff(this.claudeView);
        },

        closeRunDiff() {
            this.runDiffOpen = false;
            this._resetDiff();
        },

        // The task card's diff icon: the same view in a modal.
        openDiff(task) {
            this.diffTask = task;
            this.loadDiff(task.id);
        },

        closeDiff() {
            this.diffTask = null;
            this._resetDiff();
        },

        _resetDiff() {
            this.diff = null;
            this.diffSelected = null;
        },

        // The task id the diff view currently shows, or null when closed.
        get _diffTaskId() {
            if (this.diffTask) return this.diffTask.id;
            return this.runDiffOpen ? this.claudeView : null;
        },

        async loadDiff(id) {
            if (id == null) return;
            this.diffLoading = true;
            let data = { git: false, files: [] };
            try {
                const r = await fetch(`/api/tasks/${id}/diff`);
                if (r.ok) data = await r.json();
            } catch (_e) { /* shown as "no changes" */ }
            this.diffLoading = false;
            if (this._diffTaskId !== id) return;   // switched / closed meanwhile
            this.diff = data;
            // Keep the selection across a reload when the file is still there.
            if (!data.files.some(f => this.diffKey(f) === this.diffSelected)) {
                this.diffSelected = data.files.length ? this.diffKey(data.files[0]) : null;
            }
        },

        // A file's identity across the run's directories (the same relative
        // path may exist in two repos).
        diffKey(f) {
            return `${f.dir}/${f.path}`;
        },

        // The change set grouped by held directory, in the API's order.
        get diffGroups() {
            const groups = [];
            for (const f of (this.diff ? this.diff.files : [])) {
                let g = groups[groups.length - 1];
                if (!g || g.dir !== f.dir) groups.push(g = { dir: f.dir, files: [] });
                g.files.push(f);
            }
            return groups;
        },

        get diffHtml() {
            const f = this.diff && this.diff.files.find(x => this.diffKey(x) === this.diffSelected);
            return f ? renderDiff(f.diff) : '';
        },

        // Splitters on the left edge of the report pane and of the terminal
        // pane (split mode).
        startRunReportResize(ev) {
            this._startPaneResize(ev, this.runReportWidth, (w) => { this.runReportWidth = w; }, LS_KEY_RUN_REPORT_WIDTH);
        },

        startRunTermResize(ev) {
            this._startPaneResize(ev, this.runTermWidth, (w) => { this.runTermWidth = w; }, LS_KEY_RUN_TERM_WIDTH);
        },

        // Drag a side pane's left edge -- same pointer-capture scheme as the
        // sidebar splitter. ``set`` stores the clamped width while dragging;
        // it lands in localStorage under ``lsKey`` on release, and the
        // terminal refits.
        _startPaneResize(ev, startWidth, set, lsKey) {
            const handle = ev.currentTarget;
            const startX = ev.clientX;
            let width = startWidth;
            const onMove = (e) => {
                width = clampRunPaneWidth(startWidth - (e.clientX - startX));
                set(width);
            };
            const onUp = () => {
                handle.removeEventListener('pointermove', onMove);
                handle.removeEventListener('pointerup', onUp);
                document.body.classList.remove('tracker-resizing');
                localStorage.setItem(lsKey, String(width));
                this._fitAndSync(this.claudeView);
            };
            handle.setPointerCapture(ev.pointerId);
            handle.addEventListener('pointermove', onMove);
            handle.addEventListener('pointerup', onUp);
            document.body.classList.add('tracker-resizing');
            ev.preventDefault();
        },

        // Mark the active task done straight from the run header. The PATCH tears
        // down the server-side session (the reaper stops it on status=done), so
        // we just drop its tab and refresh.
        async markDoneFromClaudeRun() {
            const id = this.claudeView;
            if (id == null) return;
            const r = await this.patch(id, { status: 'done' });
            if (!r || !r.ok) return;
            this._dropTab(id);
            await this.refreshAll();
            this.loadClaudeSessions();
        },
    };
    // Plugin mixins: each enabled plugin's script pushed a factory onto
    // window.ntaskerPlugins (see index.html); its state + methods merge into
    // the component. A plugin may define pluginInit(), called from init().
    // The factory receives the base object so it can extend nested state
    // (form.context, say) before Alpine makes the component reactive. Merged
    // via property descriptors, not Object.assign, so a mixin's getters stay
    // getters instead of being evaluated once at construction.
    for (const factory of (window.ntaskerPlugins || [])) {
        Object.defineProperties(base, Object.getOwnPropertyDescriptors(factory(base)));
    }
    return base;
}
