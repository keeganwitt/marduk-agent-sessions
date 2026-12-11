import { getVersion } from "@tauri-apps/api/app";
import { Channel, invoke } from "@tauri-apps/api/core";
import type { ColumnPrefs } from "./columns";
import type { Theme } from "./theme";
import type {
  AgentHelp,
  ArchiveResult,
  CliStatus,
  DeleteResult,
  FileDetail,
  Label,
  LegacyDeleteResult,
  LegacyFolder,
  MemoryStore,
  OrphanWorkspace,
  PreviewItem,
  ProjectPurge,
  ScanProgress,
  ScanResponse,
  TaskProgress,
  TerminalPreference,
  TerminalSettings,
  Transcript,
  WorkspaceCleanup,
} from "./types";

export function scanSessions(
  onProgress: (progress: ScanProgress) => void = () => {},
): Promise<ScanResponse> {
  const channel = new Channel<ScanProgress>();
  channel.onmessage = onProgress;
  return invoke("scan_sessions", { onProgress: channel });
}

export function previewDelete(uids: string[]): Promise<PreviewItem[]> {
  return invoke("preview_delete", { uids });
}

function progressChannel(
  onProgress: (progress: TaskProgress) => void,
): Channel<TaskProgress> {
  const channel = new Channel<TaskProgress>();
  channel.onmessage = onProgress;
  return channel;
}

export function deleteSessions(
  uids: string[],
  onProgress: (progress: TaskProgress) => void = () => {},
  workspaceUids: string[] = [],
  permanentFilesystemUids: string[] = [],
): Promise<DeleteResult[]> {
  return invoke("delete_sessions", {
    uids,
    workspaceUids,
    permanentFilesystemUids,
    onProgress: progressChannel(onProgress),
  });
}

export function previewOrphanWorkspaces(): Promise<OrphanWorkspace[]> {
  return invoke("preview_orphan_workspaces");
}

export function trashOrphanWorkspaces(
  threadIds: string[],
): Promise<Record<string, WorkspaceCleanup>> {
  return invoke("trash_orphan_workspaces", { threadIds });
}

export function previewLegacyData(): Promise<LegacyFolder[]> {
  return invoke("preview_legacy_data");
}

export function deleteLegacyData(
  ids: string[],
  permanent: boolean,
): Promise<LegacyDeleteResult[]> {
  return invoke("delete_legacy_data", { ids, permanent });
}

export function revealLegacyFolder(path: string): Promise<void> {
  return invoke("reveal_legacy_folder", { path });
}

export function toggleArchive(
  uids: string[],
  onProgress: (progress: TaskProgress) => void = () => {},
): Promise<ArchiveResult[]> {
  return invoke("toggle_archive", {
    uids,
    onProgress: progressChannel(onProgress),
  });
}

export function revealSessionFile(path: string): Promise<void> {
  return invoke("reveal_session_file", { path });
}

export function openProjectDir(uid: string): Promise<void> {
  return invoke("open_project_dir", { uid });
}

export function resumeSession(uid: string, desktop: boolean): Promise<void> {
  return invoke("resume_session", { uid, desktop });
}

export function terminalSettings(): Promise<TerminalSettings> {
  return invoke("terminal_settings");
}

export function setTerminal(terminal: TerminalPreference): Promise<void> {
  return invoke("set_terminal", { terminal });
}

export function loadTranscript(uid: string): Promise<Transcript> {
  return invoke("load_transcript", { uid });
}

/** A UI preference saved by name in the settings file, or null if never saved. */
export function getUiPref(key: string): Promise<unknown> {
  return invoke("get_ui_pref", { key });
}

export function saveUiPref(key: string, value: unknown): Promise<void> {
  return invoke("set_ui_pref", { key, value });
}

/** The saved language setting (`system` or a locale id). */
export function getLanguage(): Promise<string> {
  return invoke("get_language");
}

export function saveLanguage(language: string): Promise<void> {
  return invoke("set_language", { language });
}

/** Saved column prefs from the settings file, or null before any were saved there. */
export function getColumns(): Promise<unknown> {
  return invoke("get_columns");
}

export function saveColumns(columns: ColumnPrefs): Promise<void> {
  return invoke("set_columns", { columns });
}

export function listMemory(): Promise<MemoryStore[]> {
  return invoke("list_memory");
}

export function memoryLeftBehind(uids: string[]): Promise<MemoryStore[]> {
  return invoke("memory_left_behind", { uids });
}

export function purgesLeftBehind(uids: string[]): Promise<ProjectPurge[]> {
  return invoke("purges_left_behind", { uids });
}

/** Permanent. Refused while the project still has sessions. Returns the command that ran. */
export function purgeProject(agent: string, folder: string): Promise<string> {
  return invoke("purge_project", { agent, folder });
}

export function readMemoryFile(path: string): Promise<string> {
  return invoke("read_memory_file", { path });
}

/** With `onlyIfUnused`, refused while any session in the memory's project is left. */
export function trashMemory(
  folder: string,
  onlyIfUnused: boolean,
): Promise<void> {
  return invoke("trash_memory", { folder, onlyIfUnused });
}

export function revealMemory(path: string): Promise<void> {
  return invoke("reveal_memory", { path });
}

export function agentHelp(): Promise<AgentHelp[]> {
  return invoke("agent_help");
}

export function cliStatuses(): Promise<CliStatus[]> {
  return invoke("cli_statuses");
}

export function setCliPath(
  agent: string,
  path: string | null,
): Promise<CliStatus[]> {
  return invoke("set_cli_path", { agent, path });
}

export function getTheme(): Promise<Theme> {
  return invoke("get_theme");
}

export function saveTheme(theme: Theme): Promise<void> {
  return invoke("set_theme", { theme });
}

export function listLabels(): Promise<Label[]> {
  return invoke("list_labels");
}

export function createLabel(name: string, color: string): Promise<Label> {
  return invoke("create_label", { name, color });
}

export function updateLabel(
  id: number,
  name: string,
  color: string,
): Promise<void> {
  return invoke("update_label", { id, name, color });
}

export function deleteLabel(id: number): Promise<void> {
  return invoke("delete_label", { id });
}

export function applyLabels(
  uids: string[],
  add: number[],
  remove: number[],
): Promise<void> {
  return invoke("apply_labels", { uids, add, remove });
}

export function fileDetails(paths: string[]): Promise<FileDetail[]> {
  return invoke("file_details", { paths });
}

/** The app's version, from its bundle configuration. */
export function appVersion(): Promise<string> {
  return getVersion();
}
