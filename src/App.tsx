import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DeleteDialog } from "./components/DeleteDialog";
import { FilesDialog } from "./components/FilesDialog";
import { HelpDialog } from "./components/HelpDialog";
import { LegacyDataDialog } from "./components/LegacyDataDialog";
import { MemoryView } from "./components/MemoryView";
import { OrphanWorkspacesDialog } from "./components/OrphanWorkspacesDialog";
import { LabelMenu } from "./components/LabelMenu";
import { SettingsDialog } from "./components/SettingsDialog";
import { TranscriptPanel } from "./components/TranscriptPanel";
import { Filters } from "./components/Filters";
import { ColumnsMenu, SessionTable } from "./components/SessionTable";
import {
  DEFAULT_FILTERS,
  EMPTY_FILTER,
  agentTypeOptions,
  modelOptions,
  projectOptions,
  reasoningEffortOptions,
  restoreChosenFilters,
  hasSubagents,
  sessionMatcher,
  type FilterId,
} from "./lib/filter";
import { rangeBetween, withLeftoverSubagents } from "./lib/selection";
import { applyTheme, isTheme } from "./lib/theme";
import { progressPercent } from "./lib/format";
import { nextColor } from "./lib/labels";
import { buildTree } from "./lib/tree";
import { useI18n, type I18n } from "./i18n/context";
import type { MessageKey } from "./i18n/messages";
import {
  applyLabels,
  createLabel,
  deleteSessions,
  getColumns,
  getTheme,
  getUiPref,
  listLabels,
  memoryLeftBehind,
  purgeProject,
  purgesLeftBehind,
  openProjectDir,
  resumeSession,
  previewDelete,
  revealSessionFile,
  saveColumns,
  saveUiPref,
  scanSessions,
  toggleArchive,
  trashMemory,
} from "./lib/ipc";
import {
  loadColumnPrefs,
  parseColumnPrefs,
  saveColumnPrefs,
  type ColumnPrefs,
} from "./lib/columns";
import {
  DEFAULT_SORT,
  nextSort,
  type SortKey,
  type SortState,
} from "./lib/sort";
import {
  isArchivable,
  isDeletable,
  isSelectable,
  type ArchiveResult,
  type DeleteResult,
  type PreviewItem,
  type Label,
  type MemoryStore,
  type ProjectPurge,
  type ScanProgress,
  type ScanResponse,
  type TaskProgress,
  type SessionRow,
} from "./lib/types";
import "./App.css";

interface Notice {
  text: string;
  problems: string[];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function deleteNotice(results: DeleteResult[], t: I18n["t"]): Notice {
  const trashed = results.filter(
    (result) => result.status === "trashed",
  ).length;
  const deleted = results.filter(
    (result) => result.status === "deleted",
  ).length;
  const problems = results.flatMap((result) =>
    result.status === "refused" || result.status === "failed"
      ? [result.message]
      : [],
  );
  const parts = [
    trashed > 0 && t("app.notice.trashed", { count: trashed }),
    deleted > 0 && t("app.notice.deleted", { count: deleted }),
    problems.length > 0 &&
      t("app.notice.deleteFailed", { count: problems.length }),
  ].filter(Boolean);
  return {
    text: parts.join(" ") || t("app.notice.nothingDeleted"),
    problems,
  };
}

function archiveNotice(results: ArchiveResult[], t: I18n["t"]): Notice {
  const archived = results.filter(
    (result) => result.status === "done" && result.archived,
  ).length;
  const restored = results.filter(
    (result) => result.status === "done" && !result.archived,
  ).length;
  const problems = results.flatMap((result) =>
    result.status === "done" ? [] : [result.message],
  );
  const parts = [
    archived > 0 && t("app.notice.archived", { count: archived }),
    restored > 0 && t("app.notice.unarchived", { count: restored }),
    problems.length > 0 &&
      t("app.notice.changeFailed", { count: problems.length }),
  ].filter(Boolean);
  return {
    text: parts.join(" ") || t("app.notice.nothingChanged"),
    problems,
  };
}

function NoticeBanner({
  notice,
  onDismiss,
}: {
  notice: Notice;
  onDismiss: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      className={notice.problems.length > 0 ? "banner warn" : "banner"}
      role="status"
    >
      <span>{notice.text}</span>
      {notice.problems.length > 0 && (
        <ul>
          {notice.problems.map((problem, index) => (
            <li key={index}>{problem}</li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onDismiss}>
        {t("app.dismiss")}
      </button>
    </div>
  );
}

function BusyIndicator({
  label,
  progress,
  overlay = false,
}: {
  label: string;
  progress: ScanProgress | TaskProgress | null;
  overlay?: boolean;
}) {
  const { t } = useI18n();
  const percent = progressPercent(progress);
  return (
    <div
      className={overlay ? "busy overlay-busy" : "busy"}
      role="status"
      aria-live="polite"
    >
      {percent === null ? (
        <span className="spinner" aria-hidden="true" />
      ) : (
        <progress
          className="scan-progress"
          max={100}
          value={percent}
          aria-label={
            progress && "agent" in progress
              ? t("app.scanProgress")
              : t("app.archiveProgress")
          }
        />
      )}
      <span>
        {progress && "agent" in progress && progress.agent
          ? t("app.scanningAgent", { agent: progress.agent })
          : label}
        {percent !== null && ` ${percent}%`}
      </span>
    </div>
  );
}

export default function App() {
  const { t, bytes } = useI18n();
  const [scan, setScan] = useState<ScanResponse | null>(null);
  const [scannedAt, setScannedAt] = useState(() => new Date());
  const [activity, setActivity] = useState<MessageKey | null>("app.scanning");
  const busy = activity !== null;
  const [progress, setProgress] = useState<ScanProgress | TaskProgress | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState(EMPTY_FILTER);
  const [chosenFilters, setChosenFilters] = useState<FilterId[]>([
    ...DEFAULT_FILTERS,
  ]);
  useEffect(() => {
    Promise.all([getUiPref("shownFilters"), getUiPref("filters")]).then(
      ([saved, legacyAdded]) =>
        setChosenFilters(restoreChosenFilters(saved, legacyAdded)),
      () => {},
    );
  }, []);
  const changeChosenFilters = useCallback((chosen: FilterId[]) => {
    setChosenFilters(chosen);
    void saveUiPref("shownFilters", chosen).catch(() => {});
  }, []);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [preview, setPreview] = useState<PreviewItem[] | null>(null);
  const [memoryOffers, setMemoryOffers] = useState<MemoryStore[]>([]);
  const [purgeOffers, setPurgeOffers] = useState<ProjectPurge[]>([]);
  const [view, setView] = useState<"sessions" | "memory">("sessions");
  const [deleting, setDeleting] = useState(false);
  const [deleteProgress, setDeleteProgress] = useState<TaskProgress | null>(
    null,
  );
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [filesFor, setFilesFor] = useState<SessionRow | null>(null);
  const [transcriptFor, setTranscriptFor] = useState<SessionRow | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [orphanOpen, setOrphanOpen] = useState(false);
  const [legacyOpen, setLegacyOpen] = useState(false);
  const [cleanupMenuOpen, setCleanupMenuOpen] = useState(false);
  const cleanupMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!cleanupMenuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCleanupMenuOpen(false);
    };
    const onPointerDown = (event: MouseEvent) => {
      if (
        cleanupMenuRef.current &&
        !cleanupMenuRef.current.contains(event.target as Node)
      ) {
        setCleanupMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [cleanupMenuOpen]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [labelMenuOpen, setLabelMenuOpen] = useState(false);
  const [columns, setColumns] = useState<ColumnPrefs>(loadColumnPrefs);

  const columnsLoaded = useRef(false);
  useEffect(() => {
    getColumns()
      .then(
        (saved) => {
          if (saved === null || saved === undefined) {
            void saveColumns(loadColumnPrefs()).catch(() => {});
          } else {
            setColumns(parseColumnPrefs(saved));
          }
        },
        () => {},
      )
      .finally(() => {
        columnsLoaded.current = true;
      });
  }, []);
  // Resizing changes widths continuously; only the settled width is written to disk.
  useEffect(() => {
    saveColumnPrefs(columns);
    if (!columnsLoaded.current) return;
    const timer = setTimeout(
      () => void saveColumns(columns).catch(() => {}),
      400,
    );
    return () => clearTimeout(timer);
  }, [columns]);
  const labelsById = useMemo(
    () => new Map(labels.map((label) => [label.id, label])),
    [labels],
  );

  const refreshLabels = useCallback(async () => {
    try {
      setLabels(await listLabels());
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, []);

  /** Shows a scan's result. The "Scanning" state must already be showing, as it is on startup. */
  const finishScan = useCallback(
    (request: Promise<ScanResponse>) =>
      request
        .then(
          async (result) => {
            setScan(result);
            setScannedAt(new Date());
            setSelected(new Set());
            await refreshLabels();
          },
          (caught: unknown) => setError(errorMessage(caught)),
        )
        .finally(() => {
          setActivity(null);
          setProgress(null);
        }),
    [refreshLabels],
  );

  const rescan = useCallback(async () => {
    setActivity("app.scanning");
    setError(null);
    setProgress(null);
    await finishScan(scanSessions(setProgress));
  }, [finishScan]);

  useEffect(() => {
    void finishScan(scanSessions(setProgress));
  }, [finishScan]);

  useEffect(() => {
    getTheme().then(
      (theme) => isTheme(theme) && applyTheme(theme),
      () => {},
    );
  }, []);

  const projects = useMemo(() => projectOptions(scan?.sessions ?? []), [scan]);
  const models = useMemo(() => modelOptions(scan?.sessions ?? []), [scan]);
  const reasoningEfforts = useMemo(
    () => reasoningEffortOptions(scan?.sessions ?? []),
    [scan],
  );
  const agentTypes = useMemo(
    () => agentTypeOptions(scan?.sessions ?? []),
    [scan],
  );
  const subagentsPresent = useMemo(
    () => hasSubagents(scan?.sessions ?? []),
    [scan],
  );
  const emptyPresent = useMemo(
    () => (scan?.sessions ?? []).some((session) => session.empty),
    [scan],
  );
  const matcher = useMemo(
    () => sessionMatcher(filter, scannedAt, scan?.sessions ?? []),
    [filter, scannedAt, scan],
  );
  const matching = useMemo(
    () => (scan ? scan.sessions.filter(matcher) : []),
    [scan, matcher],
  );
  const rows = useMemo(
    () => (scan ? buildTree(scan.sessions, matcher, sort, expanded) : []),
    [scan, matcher, sort, expanded],
  );
  const visible = rows.map((row) => row.session);
  const selectedVisible = visible.filter((session) =>
    selected.has(session.uid),
  );
  const toDelete = withLeftoverSubagents(
    selectedVisible.filter(isDeletable),
    scan?.sessions ?? [],
  );
  const toArchive = selectedVisible.filter(
    (session) => isArchivable(session) && !session.archived,
  );
  const toUnarchive = selectedVisible.filter(
    (session) => isArchivable(session) && session.archived,
  );
  const deleteBytes = toDelete.reduce(
    (total, session) => total + session.sizeBytes,
    0,
  );
  if (labelMenuOpen && selectedVisible.length === 0) setLabelMenuOpen(false);
  const selectedBytes = selectedVisible.reduce(
    (total, session) => total + session.sizeBytes,
    0,
  );
  const matchingBytes = matching.reduce(
    (total, session) => total + session.sizeBytes,
    0,
  );
  const incompleteAgents =
    scan?.agents.filter((agent) => !agent.complete) ?? [];

  const toggleExpanded = (uid: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });

  const selectionAnchor = useRef<string | null>(null);

  const toggle = (uid: string, extend: boolean) => {
    const select = !selected.has(uid);
    const range = extend
      ? rangeBetween(
          visible.map((session) => session.uid),
          selectionAnchor.current,
          uid,
        )
      : [uid];
    const selectable = new Set(
      visible.filter(isSelectable).map((session) => session.uid),
    );
    selectionAnchor.current = uid;
    setSelected((current) => {
      const next = new Set(current);
      for (const id of range) {
        if (!selectable.has(id)) continue;
        if (select) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const setMany = (uids: string[], select: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const uid of uids) {
        if (select) next.add(uid);
        else next.delete(uid);
      }
      return next;
    });

  const openPreview = async () => {
    setError(null);
    try {
      const items = await previewDelete(toDelete.map((session) => session.uid));
      const ready = items
        .filter((item) => item.refusedReason === null)
        .map((item) => item.uid);
      const [memory, purges] =
        ready.length > 0
          ? await Promise.all([
              memoryLeftBehind(ready).catch(() => []),
              purgesLeftBehind(ready).catch(() => []),
            ])
          : [[], []];
      setMemoryOffers(memory);
      setPurgeOffers(purges);
      setPreview(items);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const confirmDelete = async (
    uids: string[],
    memoryFolders: string[],
    purges: ProjectPurge[],
    workspaceUids: string[],
    permanentFilesystemUids: string[],
  ) => {
    setDeleting(true);
    const sessionSteps = uids.length + workspaceUids.length;
    const total = sessionSteps + memoryFolders.length + purges.length;
    let followUpsDone = 0;
    const advanceFollowUp = () => {
      followUpsDone += 1;
      setDeleteProgress({ done: sessionSteps + followUpsDone, total });
    };
    setDeleteProgress({ done: 0, total });
    try {
      const outcome = await deleteSessions(
        uids,
        (progress) => setDeleteProgress({ done: progress.done, total }),
        workspaceUids,
        permanentFilesystemUids,
      );
      setDeleteProgress({ done: sessionSteps, total });
      const workspaces = outcome.flatMap((result) =>
        result.status === "deleted" && result.workspace
          ? [result.workspace]
          : [],
      );
      const workspaceProblems = workspaces.flatMap((workspace) =>
        workspace.status === "kept"
          ? [t("dialogs.workspace.kept", { reason: workspace.message })]
          : [],
      );
      const workspaceTrashed = workspaces.length - workspaceProblems.length;
      const removed = new Set(
        outcome
          .filter(
            (result) =>
              result.status === "trashed" || result.status === "deleted",
          )
          .map((r) => r.uid),
      );
      const removedPaths = outcome.flatMap((result) =>
        result.status === "trashed" ||
        (result.status === "deleted" && result.command === undefined)
          ? result.files
          : [],
      );
      setScan(
        (current) =>
          current && {
            ...current,
            sessions: current.sessions.filter((session) => {
              if (removed.has(session.uid)) return false;
              const transcript = session.files[0];
              return (
                !session.partOfParent ||
                !transcript ||
                !removedPaths.some(
                  (path) =>
                    transcript.startsWith(`${path}/`) ||
                    transcript.startsWith(`${path}\\`),
                )
              );
            }),
          },
      );
      setSelected(new Set());
      const memoryProblems: string[] = [];
      let memoryTrashed = 0;
      for (const folder of memoryFolders) {
        try {
          await trashMemory(folder, true);
          memoryTrashed += 1;
        } catch (caught) {
          memoryProblems.push(errorMessage(caught));
        }
        advanceFollowUp();
      }
      let purged = 0;
      for (const purge of purges) {
        try {
          await purgeProject(purge.agent, purge.folder);
          purged += 1;
        } catch (caught) {
          memoryProblems.push(errorMessage(caught));
        }
        advanceFollowUp();
      }
      const result = deleteNotice(outcome, t);
      setNotice({
        text: [
          result.text,
          memoryTrashed === 1 && t("app.notice.memoryOne"),
          memoryTrashed > 1 &&
            t("app.notice.memoryMany", { count: memoryTrashed }),
          purged > 0 && t("app.notice.purged", { count: purged }),
          workspaceTrashed > 0 &&
            t("dialogs.workspace.trashedCount", { count: workspaceTrashed }),
        ]
          .filter(Boolean)
          .join(" "),
        problems: [...result.problems, ...workspaceProblems, ...memoryProblems],
      });
      setPreview(null);
      // Agent deletes can take related sessions with them (OpenCode deletes child sessions).
      if (outcome.some((result) => result.status === "deleted")) await rescan();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setDeleting(false);
      setDeleteProgress(null);
    }
  };

  const runArchive = async (uids: string[]) => {
    setActivity("app.updatingArchive");
    setError(null);
    setProgress(null);
    try {
      const outcome = await toggleArchive(uids, setProgress);
      setNotice(archiveNotice(outcome, t));
    } catch (caught) {
      setError(errorMessage(caught));
    }
    await rescan();
  };

  const labelSelected = async (add: number[], remove: number[]) => {
    const uids = new Set(selectedVisible.map((session) => session.uid));
    setLabelMenuOpen(false);
    try {
      await applyLabels([...uids], add, remove);
      setScan(
        (current) =>
          current && {
            ...current,
            sessions: current.sessions.map((session) =>
              uids.has(session.uid)
                ? {
                    ...session,
                    labelIds: [
                      ...new Set([...session.labelIds, ...add]),
                    ].filter((id) => !remove.includes(id)),
                  }
                : session,
            ),
          },
      );
      await refreshLabels();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const newLabel = async (name: string): Promise<Label | null> => {
    try {
      const label = await createLabel(name, nextColor(labels));
      setLabels((current) =>
        [...current, label].sort((a, b) => a.name.localeCompare(b.name)),
      );
      return label;
    } catch (caught) {
      setError(errorMessage(caught));
      return null;
    }
  };

  const reveal = async (path: string) => {
    try {
      await revealSessionFile(path);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const openProject = async (session: SessionRow) => {
    setError(null);
    try {
      await openProjectDir(session.uid);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const resume = async (session: SessionRow, desktop: boolean) => {
    setError(null);
    try {
      await resumeSession(session.uid, desktop);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const copyId = async (session: SessionRow) => {
    try {
      await navigator.clipboard.writeText(session.id);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const closeFiles = useCallback(() => setFilesFor(null), []);
  const closeTranscript = useCallback(() => setTranscriptFor(null), []);

  return (
    <main className="app">
      <header className="toolbar">
        <h1 className="visually-hidden">Marduk</h1>
        <div className="view-tabs" role="tablist" aria-label={t("app.view")}>
          {(
            [
              ["sessions", t("app.view.sessions")],
              ["memory", t("app.view.memory")],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="summary">
          {scan && view === "sessions"
            ? t("app.summary", {
                shown: matching.length,
                count: scan.sessions.length,
                size: bytes(matchingBytes),
              })
            : ""}
        </span>
        {view === "sessions" && selectedVisible.length > 0 && (
          <div
            className="selection-bar"
            role="group"
            aria-label={t("app.selection", {
              count: selectedVisible.length,
              size: bytes(selectedBytes),
            })}
          >
            <span className="selection-count">
              {t("app.selection", {
                count: selectedVisible.length,
                size: bytes(selectedBytes),
              })}
            </span>
            <button
              type="button"
              className="clear-selection"
              aria-label={t("app.clearSelection")}
              title={t("app.clearSelection")}
              onClick={() => setSelected(new Set())}
            >
              ×
            </button>
            <div className="menu-anchor">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={labelMenuOpen}
                disabled={busy}
                onClick={() => setLabelMenuOpen((open) => !open)}
              >
                {t("app.labels")}
              </button>
              {labelMenuOpen && (
                <LabelMenu
                  labels={labels}
                  selected={selectedVisible}
                  onApply={(add, remove) => void labelSelected(add, remove)}
                  onCreate={newLabel}
                  onClose={() => setLabelMenuOpen(false)}
                />
              )}
            </div>
            {toArchive.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runArchive(toArchive.map((s) => s.uid))}
              >
                {t("app.archive", { count: toArchive.length })}
              </button>
            )}
            {toUnarchive.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runArchive(toUnarchive.map((s) => s.uid))}
              >
                {t("app.unarchive", { count: toUnarchive.length })}
              </button>
            )}
            {toDelete.length > 0 && (
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => void openPreview()}
              >
                {toDelete.length === selectedVisible.length
                  ? t("app.delete")
                  : t("app.deleteCount", {
                      count: toDelete.length,
                      size: bytes(deleteBytes),
                    })}
              </button>
            )}
          </div>
        )}
        {scan && view === "sessions" && (
          <input
            type="search"
            className="toolbar-search"
            aria-label={t("table.filter.search")}
            placeholder={t("table.filter.searchPlaceholder")}
            value={filter.query}
            onChange={(event) =>
              setFilter((current) => ({
                ...current,
                query: event.target.value,
              }))
            }
          />
        )}
        <div className="app-actions">
          {scan &&
            view === "sessions" &&
            ((scan.legacyCount ?? 0) > 0 ||
              (scan.orphanWorkspaceCount ?? 0) > 0) && (
              <div className="menu-anchor" ref={cleanupMenuRef}>
                <button
                  type="button"
                  className="quiet"
                  aria-haspopup="menu"
                  aria-expanded={cleanupMenuOpen}
                  disabled={busy}
                  onClick={() => setCleanupMenuOpen((open) => !open)}
                >
                  {t("dialogs.cleanup.button")}
                </button>
                {cleanupMenuOpen && (
                  <div className="filter-menu cleanup-menu" role="menu">
                    {(scan.legacyCount ?? 0) > 0 && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setCleanupMenuOpen(false);
                          setLegacyOpen(true);
                        }}
                      >
                        {t("dialogs.legacy.button", {
                          count: scan.legacyCount ?? 0,
                        })}
                      </button>
                    )}
                    {(scan.orphanWorkspaceCount ?? 0) > 0 && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setCleanupMenuOpen(false);
                          setOrphanOpen(true);
                        }}
                      >
                        {t("dialogs.workspace.orphansCount", {
                          count: scan.orphanWorkspaceCount ?? 0,
                        })}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          <button
            type="button"
            className="quiet"
            onClick={() => void rescan()}
            disabled={busy}
          >
            {t("app.rescan")}
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() => setSettingsOpen(true)}
          >
            {t("app.settings")}
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() => setHelpOpen(true)}
          >
            {t("app.help")}
          </button>
        </div>
      </header>

      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}
      {view === "sessions" &&
        incompleteAgents.map((agent) => (
          <div key={agent.id} className="banner warn" role="status">
            {t("app.unreadable", {
              agent: agent.name,
              errors: agent.errors.slice(0, 3).join("; "),
            })}
            {agent.errors.length > 3 &&
              t("app.unreadableMore", { count: agent.errors.length - 3 })}
          </div>
        ))}
      {notice && view === "sessions" && (
        <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />
      )}

      {scan && view === "sessions" && (
        <div className="filter-bar">
          <Filters
            agents={scan.agents}
            labels={labels}
            projects={projects}
            models={models}
            reasoningEfforts={reasoningEfforts}
            agentTypes={agentTypes}
            hasSubagents={subagentsPresent}
            hasEmpty={emptyPresent}
            homeDir={scan.homeDir}
            filter={filter}
            onChange={setFilter}
            chosen={chosenFilters}
            onChosenChange={changeChosenFilters}
          />
          <ColumnsMenu columns={columns} onColumnsChange={setColumns} />
        </div>
      )}
      {!scan && activity && (
        <BusyIndicator label={t(activity)} progress={progress} />
      )}
      {scan && view === "memory" && (
        <MemoryView
          sessions={scan.sessions}
          homeDir={scan.homeDir}
          now={scannedAt}
          reloadKey={scan}
          onOpenSession={setTranscriptFor}
        />
      )}
      {scan && view === "sessions" && (
        <div className="table-area" aria-busy={busy}>
          {activity && (
            <BusyIndicator label={t(activity)} progress={progress} overlay />
          )}
          <div className="table-wrap">
            <SessionTable
              rows={rows}
              columns={columns}
              onColumnsChange={setColumns}
              labelsById={labelsById}
              onToggleExpand={toggleExpanded}
              homeDir={scan.homeDir}
              selected={selected}
              now={scannedAt}
              sort={sort}
              onSort={(key: SortKey) =>
                setSort((current) => nextSort(current, key))
              }
              onToggle={toggle}
              onSetMany={setMany}
              onOpenProject={(session) => void openProject(session)}
              onFilterProject={(project) =>
                setFilter((current) => ({ ...current, project }))
              }
              onShowFiles={setFilesFor}
              onReveal={(path) => void reveal(path)}
              onResume={(session, desktop) => void resume(session, desktop)}
              onCopyId={(session) => void copyId(session)}
              onOpenTranscript={setTranscriptFor}
            />
          </div>
        </div>
      )}

      {orphanOpen && (
        <OrphanWorkspacesDialog
          onClose={(changed) => {
            setOrphanOpen(false);
            if (changed) void rescan();
          }}
        />
      )}
      {legacyOpen && (
        <LegacyDataDialog
          homeDir={scan?.homeDir ?? ""}
          onClose={(changed) => {
            setLegacyOpen(false);
            if (changed) void rescan();
          }}
        />
      )}
      {helpOpen && (
        <HelpDialog
          homeDir={scan?.homeDir ?? ""}
          onClose={() => setHelpOpen(false)}
        />
      )}
      {settingsOpen && (
        <SettingsDialog
          onClose={(changed) => {
            setSettingsOpen(false);
            if (changed) void rescan();
          }}
        />
      )}
      {transcriptFor && (
        <TranscriptPanel
          key={transcriptFor.uid}
          session={
            scan?.sessions.find(
              (session) => session.uid === transcriptFor.uid,
            ) ?? transcriptFor
          }
          labelsById={labelsById}
          onCopyId={(session) => void copyId(session)}
          onClose={closeTranscript}
        />
      )}
      {filesFor && (
        <FilesDialog
          session={filesFor}
          homeDir={scan?.homeDir ?? ""}
          onReveal={(path) => void reveal(path)}
          onClose={closeFiles}
        />
      )}

      {preview && (
        <DeleteDialog
          items={preview}
          memory={memoryOffers}
          purges={purgeOffers}
          busy={deleting}
          progress={deleteProgress}
          onConfirm={(uids, folders, purges, workspaceUids, permanentUids) =>
            void confirmDelete(
              uids,
              folders,
              purges,
              workspaceUids,
              permanentUids,
            )
          }
          onCancel={() => setPreview(null)}
          onReveal={(path) => void reveal(path)}
          homeDir={scan?.homeDir ?? ""}
        />
      )}
    </main>
  );
}
