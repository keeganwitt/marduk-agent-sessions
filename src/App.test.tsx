import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { I18nContext, makeI18n } from "./i18n/context";
import * as ipc from "./lib/ipc";
import type {
  ArchiveResult,
  DeleteResult,
  MemoryStore,
  PreviewItem,
  ScanResponse,
  SessionRow,
} from "./lib/types";
import { makeSession } from "./test/factories";

vi.mock("./lib/ipc", () => ({
  scanSessions: vi.fn(),
  previewDelete: vi.fn(),
  deleteSessions: vi.fn(),
  previewOrphanWorkspaces: vi.fn(),
  trashOrphanWorkspaces: vi.fn(),
  previewLegacyData: vi.fn(),
  deleteLegacyData: vi.fn(),
  revealLegacyFolder: vi.fn(),
  toggleArchive: vi.fn(),
  revealSessionFile: vi.fn(),
  openProjectDir: vi.fn(),
  resumeSession: vi.fn(),
  agentHelp: vi.fn(),
  appVersion: vi.fn(),
  getColumns: vi.fn(),
  saveColumns: vi.fn(),
  getUiPref: vi.fn(),
  saveUiPref: vi.fn(),
  listMemory: vi.fn(),
  memoryLeftBehind: vi.fn(),
  purgesLeftBehind: vi.fn(),
  purgeProject: vi.fn(),
  readMemoryFile: vi.fn(),
  trashMemory: vi.fn(),
  revealMemory: vi.fn(),
  loadTranscript: vi.fn(),
  getTheme: vi.fn(),
  listLabels: vi.fn(),
  createLabel: vi.fn(),
  applyLabels: vi.fn(),
  fileDetails: vi.fn(),
}));

const scanSessions = vi.mocked(ipc.scanSessions);
const previewDelete = vi.mocked(ipc.previewDelete);
const deleteSessions = vi.mocked(ipc.deleteSessions);
const toggleArchive = vi.mocked(ipc.toggleArchive);
const revealSessionFile = vi.mocked(ipc.revealSessionFile);
const openProjectDir = vi.mocked(ipc.openProjectDir);
const loadTranscript = vi.mocked(ipc.loadTranscript);
const getTheme = vi.mocked(ipc.getTheme);

function rowTitles(): string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      (within(row).getAllByRole("cell")[1].textContent ?? "").trim(),
    );
}

function scanOf(...sessions: SessionRow[]): ScanResponse {
  return {
    agents: [
      {
        id: "claude",
        name: "Claude Code",
        complete: true,
        errors: [],
        sessionCount: sessions.length,
      },
    ],
    sessions,
    homeDir: "/Users/me",
  };
}

function memoryStore(overrides: Partial<MemoryStore>): MemoryStore {
  return {
    agent: "claude",
    agentName: "Claude Code",
    folder: "/c/projects/-old/memory",
    projectDir: "/Users/me/old",
    projectExists: true,
    sessions: 0,
    files: [
      {
        path: "/c/projects/-old/memory/MEMORY.md",
        title: "MEMORY.md",
        description: null,
        kind: "index",
        sessionId: null,
        modified: null,
        size: 10,
      },
      {
        path: "/c/projects/-old/memory/git.md",
        title: "git",
        description: "Use the personal email",
        kind: "feedback",
        sessionId: null,
        modified: null,
        size: 20,
      },
    ],
    problems: [],
    note: null,
    canTrash: true,
    ...overrides,
  };
}

function previewOf(
  overrides: Partial<PreviewItem> & { uid: string },
): PreviewItem {
  return {
    title: overrides.uid,
    agentName: "Claude Code",
    files: [`/p/${overrides.uid}.jsonl`],
    permanent: false,
    command: null,
    warning: null,
    refusedReason: null,
    ...overrides,
  };
}

describe("App", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getTheme.mockResolvedValue("system");
    vi.mocked(ipc.listLabels).mockResolvedValue([]);
    vi.mocked(ipc.fileDetails).mockResolvedValue([]);
    vi.mocked(ipc.memoryLeftBehind).mockResolvedValue([]);
    vi.mocked(ipc.purgesLeftBehind).mockResolvedValue([]);
    vi.mocked(ipc.getColumns).mockResolvedValue(null);
    vi.mocked(ipc.saveColumns).mockResolvedValue();
    vi.mocked(ipc.getUiPref).mockResolvedValue(null);
    vi.mocked(ipc.saveUiPref).mockResolvedValue();
    vi.mocked(ipc.appVersion).mockResolvedValue("1.2.3");
    localStorage.clear();
  });

  it("labels selected sessions from the Labels menu, then filters by label", async () => {
    const user = userEvent.setup();
    const work = { id: 1, name: "Work", color: "blue", count: 0 };
    vi.mocked(ipc.listLabels).mockResolvedValue([work]);
    vi.mocked(ipc.applyLabels).mockResolvedValue();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "a", title: "Alpha" }),
        makeSession({ uid: "b", title: "Beta", labelIds: [1] }),
      ),
    );

    render(<App />);
    expect(await screen.findByText("Alpha")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Labels ▾" }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("checkbox", { name: "Select all sessions shown" }),
    );
    await user.click(screen.getByRole("button", { name: "Labels ▾" }));

    const menu = screen.getByRole("dialog", { name: "Labels" });
    const workBox = within(menu).getByRole("checkbox", {
      name: "Work",
    }) as HTMLInputElement;
    expect(workBox.indeterminate).toBe(true);
    await user.click(workBox);
    await user.click(within(menu).getByRole("button", { name: "Apply" }));

    expect(ipc.applyLabels).toHaveBeenCalledWith(["a", "b"], [1], []);
    expect(
      screen.getAllByText("Work", { selector: ".label-chip" }),
    ).toHaveLength(2);

    await user.selectOptions(screen.getByLabelText("Label"), "none");
    expect(
      screen.getByText("No sessions match these filters."),
    ).toBeInTheDocument();
  });

  it("creates a label from the menu and checks it", async () => {
    const user = userEvent.setup();
    vi.mocked(ipc.createLabel).mockResolvedValue({
      id: 9,
      name: "Keep",
      color: "red",
      count: 0,
    });
    vi.mocked(ipc.applyLabels).mockResolvedValue();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "a", title: "Alpha" })),
    );

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Alpha" }),
    );
    await user.click(screen.getByRole("button", { name: "Labels ▾" }));
    await user.type(
      screen.getByPlaceholderText("Find or create a label"),
      "Keep",
    );
    await user.click(screen.getByRole("button", { name: "Create “Keep”" }));

    expect(ipc.createLabel).toHaveBeenCalledWith("Keep", expect.any(String));
    const keep = screen.getByRole("checkbox", {
      name: "Keep",
    }) as HTMLInputElement;
    expect(keep.checked).toBe(true);
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(ipc.applyLabels).toHaveBeenCalledWith(["a"], [9], []);
  });

  it("applies the saved theme on startup", async () => {
    getTheme.mockResolvedValue("light");
    scanSessions.mockResolvedValue(scanOf());

    render(<App />);

    await vi.waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe("light"),
    );
  });

  it("previews and trashes selected sessions, then removes them from the list", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "u1", title: "Old work" }),
        makeSession({ uid: "u2", title: "Other work" }),
      ),
    );
    previewDelete.mockResolvedValue([
      previewOf({
        uid: "u1",
        title: "Old work",
        files: ["/p/u1.jsonl", "/p/u1"],
      }),
    ]);
    deleteSessions.mockResolvedValue([
      { status: "trashed", uid: "u1", files: ["/p/u1.jsonl", "/p/u1"] },
    ]);

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Old work" }),
    );
    await user.click(screen.getByRole("button", { name: "Delete…" }));

    const dialog = await screen.findByRole("dialog");
    expect(previewDelete).toHaveBeenCalledWith(["u1"]);
    expect(
      within(dialog).getByText(/Move 1 session to the Trash\?/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("u1.jsonl")).toBeInTheDocument();
    expect(within(dialog).getByText("/p")).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole("button", { name: "Move to Trash" }),
    );

    expect(deleteSessions).toHaveBeenCalledWith(
      ["u1"],
      expect.any(Function),
      [],
      [],
    );
    expect(
      await screen.findByText(/Moved 1 session to the Trash/),
    ).toBeInTheDocument();
    expect(screen.queryByText("Old work")).not.toBeInTheDocument();
    expect(screen.getByText("Other work")).toBeInTheDocument();

    vi.mocked(ipc.listMemory).mockResolvedValue([]);
    await user.click(screen.getByRole("tab", { name: "Memory" }));
    expect(
      screen.queryByText(/Moved 1 session to the Trash/),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Sessions" }));
    expect(
      screen.getByText(/Moved 1 session to the Trash/),
    ).toBeInTheDocument();
  });

  it("requires a fresh opt-in and confirms permanent deletion only for the session files", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "file", title: "Claude session" }),
        makeSession({ uid: "native", title: "Codex session" }),
      ),
    );
    previewDelete.mockResolvedValue([
      previewOf({ uid: "file", files: ["/p/session.jsonl"] }),
      previewOf({ uid: "native", permanent: true, command: "codex delete" }),
    ]);
    deleteSessions.mockResolvedValue([
      { status: "deleted", uid: "file", files: ["/p/session.jsonl"] },
      { status: "deleted", uid: "native", files: [], command: "codex delete" },
    ]);

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Claude session" }),
    );
    await user.click(
      screen.getByRole("checkbox", { name: "Select Codex session" }),
    );
    const openDeleteDialog = async () => {
      await user.click(screen.getByRole("button", { name: "Delete…" }));
      return within(await screen.findByRole("dialog"));
    };
    let dialog = await openDeleteDialog();
    let choice = dialog.getByRole("checkbox", {
      name: "Delete session files permanently",
    });
    expect(choice).not.toBeChecked();
    await user.click(choice);
    expect(dialog.getByText(/This can’t be undone/)).toBeInTheDocument();
    expect(dialog.getByText("session.jsonl")).toBeInTheDocument();
    expect(deleteSessions).not.toHaveBeenCalled();
    await user.click(dialog.getByRole("button", { name: "Cancel" }));

    dialog = await openDeleteDialog();
    choice = dialog.getByRole("checkbox", {
      name: "Delete session files permanently",
    });
    expect(choice).not.toBeChecked();
    await user.click(choice);
    await user.click(
      dialog.getByRole("button", { name: "Delete permanently" }),
    );

    expect(deleteSessions).toHaveBeenCalledWith(
      expect.arrayContaining(["file", "native"]),
      expect.any(Function),
      [],
      ["file"],
    );
    expect(ipc.trashMemory).not.toHaveBeenCalled();
    expect(
      await screen.findByText(/Permanently deleted 2 sessions/),
    ).toBeInTheDocument();
  });

  it("offers the exact Codex workspace unchecked and reports when cleanup keeps it", async () => {
    const user = userEvent.setup();
    const folder = "/home/me/Documents/Codex/2026-11-06/chat";
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "u1", title: "Codex chat" })),
    );
    previewDelete.mockResolvedValue([
      previewOf({ uid: "u1", permanent: true, workspaceFolder: folder }),
    ]);
    deleteSessions.mockResolvedValue([
      {
        status: "deleted",
        uid: "u1",
        files: [],
        command: "codex delete",
        workspace: { status: "kept", message: "An archived session uses it." },
      },
    ]);
    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Codex chat" }),
    );
    await user.click(screen.getByRole("button", { name: "Delete…" }));
    const dialog = await screen.findByRole("dialog");
    const choice = within(dialog).getByRole("checkbox", {
      name: /Move this Codex workspace/,
    });
    expect(choice).not.toBeChecked();
    expect(within(dialog).getByText(folder)).toBeInTheDocument();
    await user.click(choice);
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(deleteSessions).toHaveBeenCalledWith(
      ["u1"],
      expect.any(Function),
      ["u1"],
      [],
    );
    expect(
      await screen.findByText(/Workspace kept.*An archived session uses it/),
    ).toBeInTheDocument();
  });

  it("moves only the selected orphan workspace", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue({ ...scanOf(), orphanWorkspaceCount: 2 });
    vi.mocked(ipc.previewOrphanWorkspaces).mockResolvedValue([
      { threadId: "one", folder: "/home/me/Documents/Codex/2026-11-06/one" },
      { threadId: "two", folder: "/home/me/Documents/Codex/2026-11-06/two" },
    ]);
    vi.mocked(ipc.trashOrphanWorkspaces).mockResolvedValue({
      two: { status: "trashed" },
    });
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Cleanup ▾" }));
    await user.click(
      await screen.findByRole("menuitem", {
        name: "Orphaned Codex workspaces (2)",
      }),
    );
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", {
      name: "Move to Trash",
    });
    const choice = await within(dialog).findByRole("checkbox", {
      name: /\/two$/,
    });
    expect(confirm).toBeDisabled();
    expect(choice).not.toBeChecked();
    await user.click(choice);
    await user.click(confirm);
    expect(ipc.trashOrphanWorkspaces).toHaveBeenCalledWith(["two"]);
    expect(
      await within(dialog).findByText("Workspace moved to the Trash."),
    ).toBeInTheDocument();
  });

  it("hides the cleanup menu when neither legacy folders nor orphan workspaces are found", async () => {
    scanSessions.mockResolvedValue({
      ...scanOf(),
      legacyCount: 0,
      orphanWorkspaceCount: 0,
    });
    render(<App />);
    await screen.findByRole("button", { name: "Rescan" });
    expect(
      screen.queryByRole("button", { name: "Cleanup ▾" }),
    ).not.toBeInTheDocument();
  });

  it("shows legacy data in the cleanup menu when found and supports Trash and opt-in permanent delete", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue({ ...scanOf(), legacyCount: 2 });
    vi.mocked(ipc.previewLegacyData).mockResolvedValue([
      {
        id: "antigravity-ide",
        agent: "antigravity-ide",
        agentName: "Antigravity 1",
        folder: "/home/me/.gemini/antigravity-ide",
        sizeBytes: 2048,
        fileCount: 3,
        lastModified: "2026-10-01T00:00:00Z",
        running: false,
      },
      {
        id: "jetbrains-workspace",
        agent: "jetbrains-ai-assistant",
        agentName: "JetBrains AI Assistant",
        folder:
          "/home/me/.config/JetBrains/IntelliJIdea2026.3/workspace/project.xml",
        sizeBytes: 4096,
        fileCount: 1,
        lastModified: "2026-10-05T00:00:00Z",
        running: false,
        workspaceXml: true,
      },
    ]);
    vi.mocked(ipc.deleteLegacyData).mockResolvedValue([
      {
        status: "deleted",
        id: "antigravity-ide",
        folder: "/home/me/.gemini/antigravity-ide",
      },
      {
        status: "deleted",
        id: "jetbrains-workspace",
        folder:
          "/home/me/.config/JetBrains/IntelliJIdea2026.3/workspace/project.xml",
      },
    ]);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Cleanup ▾" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Legacy data (2)" }),
    );
    const dialog = await screen.findByRole("dialog");
    const choice = await within(dialog).findByRole("checkbox", {
      name: /Antigravity 1/,
    });
    const permanent = within(dialog).getByRole("checkbox", {
      name: "Delete selected data permanently",
    });
    const confirm = within(dialog).getByRole("button", {
      name: "Move to Trash",
    });
    expect(confirm).toBeDisabled();
    await user.click(choice);
    expect(confirm).toBeEnabled();
    expect(
      within(dialog).getByText(/Quit the IDE before removing these chats/),
    ).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole("checkbox", { name: /JetBrains AI Assistant/ }),
    );
    await user.click(permanent);
    const confirmPermanent = within(dialog).getByRole("button", {
      name: "Delete permanently",
    });
    await user.click(confirmPermanent);
    expect(ipc.deleteLegacyData).toHaveBeenCalledWith(
      ["antigravity-ide", "jetbrains-workspace"],
      true,
    );
    expect(
      await within(dialog).findByText("Folder permanently deleted."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Chats permanently removed."),
    ).toBeInTheDocument();
  });

  it("offers a project's memory with its last session, unchecked, and trashes it only if chosen", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "u1",
          title: "Last one",
          projectDir: "/Users/me/old",
        }),
      ),
    );
    previewDelete.mockResolvedValue([
      previewOf({ uid: "u1", title: "Last one" }),
    ]);
    deleteSessions.mockResolvedValue([
      { status: "trashed", uid: "u1", files: ["/p/u1.jsonl"] },
    ]);
    vi.mocked(ipc.memoryLeftBehind).mockResolvedValue([
      memoryStore({ projectDir: "/Users/me/old", projectExists: false }),
    ]);
    vi.mocked(ipc.trashMemory).mockResolvedValue();

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Last one" }),
    );
    await user.click(screen.getByRole("button", { name: "Delete…" }));

    const dialog = await screen.findByRole("dialog");
    expect(ipc.memoryLeftBehind).toHaveBeenCalledWith(["u1"]);
    const offer = within(dialog).getByRole("checkbox", {
      name: /Also move Claude Code's memory for ~\/old to the Trash \(2 files\)/,
    });
    expect(offer).not.toBeChecked();
    expect(dialog).toHaveTextContent("Its project folder no longer exists");
    await user.click(offer);
    await user.click(
      within(dialog).getByRole("button", { name: "Move to Trash" }),
    );

    expect(ipc.trashMemory).toHaveBeenCalledWith(
      "/c/projects/-old/memory",
      true,
    );
    expect(
      await screen.findByText(/Moved its project's memory to the Trash/),
    ).toBeInTheDocument();
  });

  it("leaves memory alone when its offer isn't checked", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "u1", title: "Last one" })),
    );
    previewDelete.mockResolvedValue([
      previewOf({ uid: "u1", title: "Last one" }),
    ]);
    deleteSessions.mockResolvedValue([
      { status: "trashed", uid: "u1", files: ["/p/u1.jsonl"] },
    ]);
    vi.mocked(ipc.memoryLeftBehind).mockResolvedValue([memoryStore({})]);

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Last one" }),
    );
    await user.click(screen.getByRole("button", { name: "Delete…" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Move to Trash",
      }),
    );

    expect(
      await screen.findByText(/Moved 1 session to the Trash/),
    ).toBeInTheDocument();
    expect(ipc.trashMemory).not.toHaveBeenCalled();
  });

  it("purges the emptied project only when its offer is checked", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "u1", title: "Last one" })),
    );
    previewDelete.mockResolvedValue([
      previewOf({ uid: "u1", title: "Last one" }),
    ]);
    deleteSessions.mockResolvedValue([
      { status: "trashed", uid: "u1", files: ["/p/u1.jsonl"] },
    ]);
    const order: string[] = [];
    vi.mocked(ipc.memoryLeftBehind).mockResolvedValue([memoryStore({})]);
    vi.mocked(ipc.trashMemory).mockImplementation(async () => {
      order.push("memory");
    });
    vi.mocked(ipc.purgesLeftBehind).mockResolvedValue([
      {
        agent: "claude",
        agentName: "Claude Code",
        folder: "/c/projects/-Users-me-old",
        projectDir: "/Users/me/old",
        command: "/bin/claude purge -y /Users/me/old",
      },
    ]);
    vi.mocked(ipc.purgeProject).mockImplementation(async () => {
      order.push("purge");
      return "/bin/claude purge -y /Users/me/old";
    });

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Last one" }),
    );
    await user.click(screen.getByRole("button", { name: "Delete…" }));

    const dialog = await screen.findByRole("dialog");
    expect(ipc.purgesLeftBehind).toHaveBeenCalledWith(["u1"]);
    const offer = within(dialog).getByRole("checkbox", {
      name: /Also purge Claude Code's data for ~\/old/,
    });
    expect(offer).not.toBeChecked();
    expect(dialog).toHaveTextContent("/bin/claude purge -y /Users/me/old");
    expect(dialog).toHaveTextContent(
      "permanently deletes the project's memory",
    );
    await user.click(offer);
    await user.click(
      within(dialog).getByRole("checkbox", {
        name: /Also move Claude Code's memory/,
      }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Move to Trash" }),
    );

    expect(
      await screen.findByText(/Purged 1 project's data/),
    ).toBeInTheDocument();
    expect(ipc.purgeProject).toHaveBeenCalledWith(
      "claude",
      "/c/projects/-Users-me-old",
    );
    expect(order).toEqual(["memory", "purge"]);
  });

  it("doesn't purge when the purge offer isn't checked", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "u1", title: "Last one" })),
    );
    previewDelete.mockResolvedValue([
      previewOf({ uid: "u1", title: "Last one" }),
    ]);
    deleteSessions.mockResolvedValue([
      { status: "trashed", uid: "u1", files: ["/p/u1.jsonl"] },
    ]);
    vi.mocked(ipc.purgesLeftBehind).mockResolvedValue([
      {
        agent: "claude",
        agentName: "Claude Code",
        folder: "/c/projects/-Users-me-old",
        projectDir: "/Users/me/old",
        command: "/bin/claude purge -y /Users/me/old",
      },
    ]);

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Last one" }),
    );
    await user.click(screen.getByRole("button", { name: "Delete…" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Move to Trash",
      }),
    );

    expect(
      await screen.findByText(/Moved 1 session to the Trash/),
    ).toBeInTheDocument();
    expect(ipc.purgeProject).not.toHaveBeenCalled();
  });

  it("switches to the Memory tab", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(scanOf(makeSession({ title: "A session" })));
    vi.mocked(ipc.listMemory).mockResolvedValue([memoryStore({})]);

    render(<App />);
    await screen.findByText("A session");
    await user.click(screen.getByRole("tab", { name: "Memory" }));

    expect(
      await screen.findByRole("heading", { name: "~/old" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
    expect(screen.queryByText("A session")).not.toBeInTheDocument();
  });

  it("reveals a file from the confirmation dialog", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "u1", title: "Old work" })),
    );
    previewDelete.mockResolvedValue([
      previewOf({ uid: "u1", files: ["/p/u1.jsonl", "/p/u1"] }),
    ]);
    revealSessionFile.mockResolvedValue();

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Old work" }),
    );
    await user.click(screen.getByRole("button", { name: "Delete…" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getAllByRole("button", { name: "Show in folder" })[1],
    );

    expect(revealSessionFile).toHaveBeenCalledWith("/p/u1");
    expect(deleteSessions).not.toHaveBeenCalled();
  });

  it("warns clearly when a delete is permanent", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "c1",
          title: "Codex thread",
          agent: "codex",
          permanentDelete: true,
        }),
      ),
    );
    previewDelete.mockResolvedValue([
      previewOf({
        uid: "c1",
        title: "Codex thread",
        permanent: true,
        command: "codex delete --force c1",
      }),
    ]);
    deleteSessions.mockResolvedValue([
      {
        status: "deleted",
        uid: "c1",
        files: ["/p/c1.jsonl"],
        command: "codex delete --force c1",
      },
    ]);

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Codex thread" }),
    );
    await user.click(screen.getByRole("button", { name: "Delete…" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Delete 1 session\?/)).toBeInTheDocument();
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      /permanently deleted/,
    );
    expect(
      within(dialog).getByText("codex delete --force c1"),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(
      await screen.findByText(/Permanently deleted 1 session/),
    ).toBeInTheDocument();
  });

  it("shows OpenCode's child-session warning and rescans after an agent delete", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "o1",
          id: "ses_parent",
          title: "Parent",
          agent: "opencode",
          permanentDelete: true,
        }),
        makeSession({
          uid: "o2",
          title: "Child",
          agent: "opencode",
          parentId: "ses_parent",
          deletedWithParent: true,
        }),
      ),
    );
    previewDelete.mockResolvedValue([
      previewOf({
        uid: "o1",
        title: "Parent",
        files: [],
        permanent: true,
        command: "opencode session delete ses_parent",
        warning: "OpenCode also deletes this session's 1 child session.",
      }),
    ]);
    deleteSessions.mockResolvedValue([
      {
        status: "deleted",
        uid: "o1",
        files: [],
        command: "opencode session delete ses_parent",
      },
    ]);

    render(<App />);
    expect(await screen.findByText("Parent")).toBeInTheDocument();
    expect(screen.queryByText("Child")).not.toBeInTheDocument();
    expect(screen.getByText("1 subagent")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Show 1 subagent session of Parent" }),
    );
    expect(screen.getByText("Child").closest("td")).toHaveStyle({
      paddingLeft: "28px",
    });
    expect(screen.queryByText("Subagent")).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Select Parent" }));
    await user.click(screen.getByRole("button", { name: "Delete…" }));

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/also deletes this session's 1 child session/),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(
      await screen.findByText(/Permanently deleted 1 session/),
    ).toBeInTheDocument();
    expect(scanSessions).toHaveBeenCalledTimes(2);
  });

  it("explains database-backed sessions in the files view", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "o1",
          title: "DB session",
          agentName: "OpenCode",
          files: [],
          database: "/data/opencode.db",
        }),
      ),
    );

    render(<App />);
    await user.click(
      await screen.findByRole("button", {
        name: "More actions for DB session",
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Files…" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/one shared database/)).toBeInTheDocument();
    expect(within(dialog).getByText("opencode.db")).toBeInTheDocument();
    expect(within(dialog).getByText("/data")).toBeInTheDocument();
  });

  it("does not let running sessions be selected", async () => {
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "r", title: "Live", running: true }),
        makeSession({
          uid: "ro",
          title: "Locked",
          readOnlyReason: "Needs the agent's CLI",
        }),
      ),
    );

    render(<App />);

    expect(
      await screen.findByRole("checkbox", { name: "Select Live" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: "Select Locked" }),
    ).toBeDisabled();
    expect(screen.getByText("Running")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Select all sessions shown" }),
    ).toBeDisabled();
  });

  it("archives and unarchives through the agent, then rescans", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "a",
          title: "Active",
          agent: "codex",
          canArchive: true,
        }),
        makeSession({
          uid: "z",
          title: "Stored",
          agent: "codex",
          canArchive: true,
          archived: true,
        }),
      ),
    );
    toggleArchive.mockResolvedValue([
      { status: "done", uid: "a", archived: true, command: "codex archive a" },
    ]);

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", {
        name: "Select all sessions shown",
      }),
    );
    expect(
      screen.getByRole("button", { name: "Unarchive 1" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Archive 1" }));

    expect(toggleArchive).toHaveBeenCalledWith(["a"], expect.any(Function));
    expect(await screen.findByText("Archived 1 session.")).toBeInTheDocument();
    expect(scanSessions).toHaveBeenCalledTimes(2);
  });

  it("shows sessions the backend refused and only confirms the rest", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "a", title: "A" }),
        makeSession({ uid: "b", title: "B" }),
      ),
    );
    previewDelete.mockResolvedValue([
      previewOf({ uid: "a", title: "A" }),
      previewOf({
        uid: "b",
        title: "B",
        files: [],
        refusedReason: "The session changed since it was scanned.",
      }),
    ]);
    deleteSessions.mockResolvedValue([
      { status: "trashed", uid: "a", files: ["/a"] },
    ]);

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", {
        name: "Select all sessions shown",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Delete…" }));

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/Move 1 session to the Trash/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/changed since it was scanned/),
    ).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole("button", { name: "Move to Trash" }),
    );

    expect(deleteSessions).toHaveBeenCalledWith(
      ["a"],
      expect.any(Function),
      [],
      [],
    );
  });

  it("sorts by a column, reverses on the second click, and clears on the third", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "1", title: "Beta", sizeBytes: 10 }),
        makeSession({ uid: "2", title: "alpha", sizeBytes: 30 }),
        makeSession({ uid: "3", title: "Gamma", sizeBytes: 20 }),
      ),
    );

    render(<App />);
    const sessionHeader = await screen.findByRole("button", {
      name: /^Session/,
    });
    expect(rowTitles()).toEqual(["Beta", "alpha", "Gamma"]);
    expect(
      screen.getByRole("columnheader", { name: /Last activity/ }),
    ).toHaveAttribute("aria-sort", "descending");

    await user.click(sessionHeader);
    expect(rowTitles()).toEqual(["alpha", "Beta", "Gamma"]);
    expect(
      screen.getByRole("columnheader", { name: /Session/ }),
    ).toHaveAttribute("aria-sort", "ascending");

    await user.click(sessionHeader);
    expect(rowTitles()).toEqual(["Gamma", "Beta", "alpha"]);

    await user.click(sessionHeader);
    expect(rowTitles()).toEqual(["Beta", "alpha", "Gamma"]);
    expect(
      screen.getByRole("columnheader", { name: /Session/ }),
    ).toHaveAttribute("aria-sort", "none");
    expect(
      screen.getByRole("columnheader", { name: /Last activity/ }),
    ).toHaveAttribute("aria-sort", "descending");

    await user.click(screen.getByRole("button", { name: /^Size/ }));
    expect(rowTitles()).toEqual(["alpha", "Gamma", "Beta"]);
  });

  it("shows a session's files without starting a delete", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "u1",
          title: "Old work",
          files: ["/p/u1.jsonl", "/p/u1"],
        }),
      ),
    );
    revealSessionFile.mockResolvedValue();
    vi.mocked(ipc.fileDetails).mockResolvedValue([
      { path: "/p/u1.jsonl", sizeBytes: 1536, isDir: false, exists: true },
      { path: "/p/u1", sizeBytes: 900, isDir: true, exists: true },
    ]);

    render(<App />);
    await user.click(
      await screen.findByRole("button", { name: "More actions for Old work" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Files…" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("u1.jsonl")).toBeInTheDocument();
    expect(await within(dialog).findByText("1.5 KB")).toBeInTheDocument();
    expect(within(dialog).getByText("u1/")).toBeInTheDocument();
    expect(within(dialog).getByText("u1.jsonl").closest("li")).toHaveAttribute(
      "title",
      "/p/u1.jsonl",
    );
    await user.click(
      within(dialog).getAllByRole("button", { name: "Show in folder" })[0],
    );
    expect(revealSessionFile).toHaveBeenCalledWith("/p/u1.jsonl");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(previewDelete).not.toHaveBeenCalled();
  });

  it("opens a transcript from its title and displays and copies the session ID", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "u1",
          id: "ses_abc123",
          agent: "opencode",
          agentName: "OpenCode",
          title: "Mystery session",
        }),
      ),
    );
    loadTranscript.mockResolvedValue({
      head: [
        {
          role: "user",
          text: "Explain the flaky test",
          timestamp: null,
          tool: null,
        },
      ],
      omitted: 0,
      tail: [],
      shortened: false,
      note: null,
    });

    render(<App />);
    await user.click(
      await screen.findByRole("button", { name: "Mystery session" }),
    );

    expect(loadTranscript).toHaveBeenCalledWith("u1");
    expect(
      await screen.findByText("Explain the flaky test"),
    ).toBeInTheDocument();
    const dialog = within(
      screen.getByRole("dialog", { name: "Mystery session" }),
    );
    expect(dialog.getByText("ses_abc123", { selector: "code" })).toBeVisible();
    await user.click(dialog.getByRole("button", { name: "Copy session ID" }));
    expect(await navigator.clipboard.readText()).toBe("ses_abc123");

    await user.click(screen.getByRole("button", { name: "Close transcript" }));
    expect(
      screen.queryByText("Explain the flaky test"),
    ).not.toBeInTheDocument();
  });

  it("restores column settings saved in the settings file", async () => {
    vi.mocked(ipc.getColumns).mockResolvedValue({
      widths: {},
      hidden: ["labels"],
      shown: ["model"],
    });
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ title: "A session", models: ["claude-opus-5-5"] })),
    );

    render(<App />);

    expect(
      await screen.findByRole("columnheader", { name: /Model/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("claude-opus-5-5")).toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: "Labels" }),
    ).not.toBeInTheDocument();
  });

  it("copies columns from the webview's storage into an empty settings file", async () => {
    localStorage.setItem(
      "marduk.columns",
      JSON.stringify({ widths: { size: 120 }, hidden: [], shown: [] }),
    );
    scanSessions.mockResolvedValue(scanOf(makeSession({ title: "A session" })));

    render(<App />);

    await vi.waitFor(() =>
      expect(ipc.saveColumns).toHaveBeenCalledWith({
        widths: { size: 120 },
        hidden: [],
        shown: [],
      }),
    );
  });

  it("saves column changes to the settings file", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(scanOf(makeSession({ title: "A session" })));

    render(<App />);
    await screen.findByText("A session");
    await user.click(screen.getByRole("button", { name: /Columns/ }));
    await user.click(screen.getByRole("checkbox", { name: "Model" }));

    await vi.waitFor(() =>
      expect(ipc.saveColumns).toHaveBeenLastCalledWith(
        expect.objectContaining({ shown: ["model"] }),
      ),
    );
  });

  it("shows a badge for the agent a session ran as, and filters by it", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "a",
          title: "Plan the data model",
          agentType: "architect",
        }),
        makeSession({ uid: "b", title: "Plain session" }),
      ),
    );

    render(<App />);
    const badge = await screen.findByText("architect", { selector: ".badge" });
    expect(badge).toHaveAttribute("title", "Ran as the architect agent");

    await user.click(screen.getByRole("button", { name: "+ Filter" }));
    await user.click(screen.getByRole("menuitem", { name: "Agent type" }));

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Agent type" }),
      "architect",
    );

    expect(
      rowTitles().map((title) => title.replace("architect", "").trim()),
    ).toEqual(["Plan the data model"]);
  });

  it("doesn't offer an Agent type filter when no session has one", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ title: "Plain session" })),
    );

    render(<App />);
    await screen.findByText("Plain session");
    await user.click(screen.getByRole("button", { name: "+ Filter" }));

    expect(
      screen.getByRole("menuitem", { name: "Status" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Agent type" })).toBeNull();
  });

  it("filters by known pin status", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "a",
          title: "Starred Claude session",
          pinned: true,
        }),
        makeSession({
          uid: "b",
          title: "Unpinned Codex thread",
          pinned: false,
        }),
        makeSession({ uid: "c", title: "Unknown pin status" }),
      ),
    );

    render(<App />);
    await screen.findByText("Starred Claude session");
    await user.click(screen.getByRole("button", { name: "+ Filter" }));
    await user.click(screen.getByRole("menuitem", { name: "Pin status" }));

    const pinFilter = screen.getByRole("combobox", { name: "Pin status" });
    await user.selectOptions(pinFilter, "pinned");
    expect(rowTitles()).toEqual(["Starred Claude session"]);
    await user.selectOptions(pinFilter, "unpinned");
    expect(rowTitles()).toEqual(["Unpinned Codex thread"]);
    await user.selectOptions(pinFilter, "all");
    expect(rowTitles()).toHaveLength(3);
  });

  it("adds, saves and removes optional filters, and clears them all", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "a", title: "Active one" }),
        makeSession({ uid: "b", title: "Archived one", archived: true }),
      ),
    );

    render(<App />);
    await screen.findByText("Active one");
    expect(screen.queryByRole("combobox", { name: "Status" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "+ Filter" }));
    await user.click(screen.getByRole("menuitem", { name: "Status" }));
    expect(ipc.saveUiPref).toHaveBeenCalledWith("shownFilters", [
      "agent",
      "olderThanDays",
      "minSizeMb",
      "label",
      "project",
      "archive",
    ]);
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Status" }),
      "archived",
    );
    expect(rowTitles()).toEqual(["Archived oneArchived"]);

    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(rowTitles()).toHaveLength(2);
    expect(
      screen.getByRole("combobox", { name: "Status" }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Remove the Status filter" }),
    );
    expect(screen.queryByRole("combobox", { name: "Status" })).toBeNull();
    expect(ipc.saveUiPref).toHaveBeenLastCalledWith("shownFilters", [
      "agent",
      "olderThanDays",
      "minSizeMb",
      "label",
      "project",
    ]);
  });

  it("filters sessions by whether they have subagents", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "p", id: "p", title: "Parent" }),
        makeSession({ uid: "c", title: "Child", parentId: "p" }),
        makeSession({ uid: "s", id: "s", title: "Solo" }),
      ),
    );
    render(<App />);
    await screen.findByText("Parent");
    expect(screen.queryByRole("combobox", { name: "Subagents" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "+ Filter" }));
    await user.click(screen.getByRole("menuitem", { name: "Subagents" }));
    const select = screen.getByRole("combobox", { name: "Subagents" });
    await user.selectOptions(select, "with");
    expect(rowTitles()).toEqual(["Parent"]);
    await user.selectOptions(select, "without");
    expect(rowTitles()).toEqual(["Solo"]);
  });

  it("filters by recorded reasoning effort and keeps the matching subagent's parent visible", async () => {
    const user = userEvent.setup();
    const parent = makeSession({
      uid: "p",
      id: "p",
      title: "Parent",
      reasoningEffort: "high",
    });
    const child = makeSession({
      uid: "c",
      title: "Child",
      parentId: "p",
      reasoningEffort: "medium",
    });
    const unrelated = makeSession({ uid: "u", title: "Unrelated" });
    scanSessions.mockResolvedValue(scanOf(parent, child, unrelated));
    render(<App />);
    await screen.findByText("Parent");
    expect(
      screen.queryByRole("combobox", { name: "Reasoning effort" }),
    ).toBeNull();

    await user.click(screen.getByRole("button", { name: "+ Filter" }));
    await user.click(
      screen.getByRole("menuitem", { name: "Reasoning effort" }),
    );
    const select = screen.getByRole("combobox", { name: "Reasoning effort" });
    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Any effort", "high (1)", "medium (1)"]);
    await user.selectOptions(select, "medium");

    expect(screen.getByText("Child")).toBeVisible();
    expect(screen.getByText("Parent").closest("tr")).toHaveClass("context-row");
    expect(screen.queryByText("Unrelated")).toBeNull();
    expect(screen.getByText(/1 of 3 sessions/)).toBeInTheDocument();

    scanSessions.mockResolvedValue(scanOf(parent, unrelated));
    await user.click(screen.getByRole("button", { name: "Rescan" }));
    expect(
      await within(select).findByRole("option", { name: "medium (0)" }),
    ).toBeInTheDocument();
    expect(select).toHaveValue("medium");
    expect(screen.queryByText("Parent")).toBeNull();

    await user.selectOptions(select, "");
    expect(screen.getByText("Parent")).toBeVisible();
    expect(screen.getByText("Unrelated")).toBeVisible();
  });

  it("finds empty sessions through an optional filter", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "said", title: "Said something" }),
        makeSession({ uid: "blank", title: "Blank", empty: true }),
      ),
    );
    render(<App />);
    await screen.findByText("Blank");
    expect(screen.queryByRole("checkbox", { name: "Empty" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "+ Filter" }));
    await user.click(screen.getByRole("menuitem", { name: "Empty" }));
    expect(screen.getByRole("checkbox", { name: "Empty" })).toBeChecked();
    expect(rowTitles()).toEqual(["Blank"]);

    await user.click(screen.getByRole("checkbox", { name: "Empty" }));
    expect(rowTitles()).toHaveLength(2);
  });

  it("offers the empty filter only when a session is empty", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "said", title: "Said something" })),
    );
    render(<App />);
    await screen.findByText("Said something");
    await user.click(screen.getByRole("button", { name: "+ Filter" }));
    expect(screen.queryByRole("menuitem", { name: "Empty" })).toBeNull();
  });

  it("offers the subagents filter only when a session has subagents", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "s", id: "s", title: "Solo" })),
    );
    render(<App />);
    await screen.findByText("Solo");
    await user.click(screen.getByRole("button", { name: "+ Filter" }));
    expect(screen.queryByRole("menuitem", { name: "Subagents" })).toBeNull();
  });

  it("finds sessions with deleted parents through an optional filter", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "p", id: "p", title: "Parent" }),
        makeSession({ uid: "c", title: "Child", parentId: "p" }),
        makeSession({
          uid: "orphan",
          title: "Orphan",
          parentId: "gone",
          parentMissing: true,
        }),
      ),
    );
    render(<App />);
    await screen.findByText("Parent");
    expect(
      screen.queryByRole("checkbox", { name: "Parent deleted" }),
    ).toBeNull();

    await user.click(screen.getByRole("button", { name: "+ Filter" }));
    await user.click(screen.getByRole("menuitem", { name: "Parent deleted" }));
    expect(
      screen.getByRole("checkbox", { name: "Parent deleted" }),
    ).toBeChecked();
    expect(rowTitles()).toEqual(["OrphanParent deleted"]);
    expect(ipc.saveUiPref).toHaveBeenCalledWith("shownFilters", [
      "agent",
      "olderThanDays",
      "minSizeMb",
      "label",
      "project",
      "parentMissing",
    ]);

    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByText("Parent")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Parent deleted" }),
    ).not.toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "Parent deleted" }));
    expect(rowTitles()).toEqual(["OrphanParent deleted"]);

    await user.click(
      screen.getByRole("button", { name: "Remove the Parent deleted filter" }),
    );
    expect(screen.getByText("Parent")).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "Parent deleted" }),
    ).toBeNull();
    expect(ipc.saveUiPref).toHaveBeenLastCalledWith("shownFilters", [
      "agent",
      "olderThanDays",
      "minSizeMb",
      "label",
      "project",
    ]);
  });

  it("restores the filters chosen in an earlier session", async () => {
    vi.mocked(ipc.getUiPref).mockImplementation(async (key) =>
      key === "shownFilters" ? ["archive", "bogus"] : null,
    );
    scanSessions.mockResolvedValue(scanOf(makeSession({ title: "A session" })));

    render(<App />);

    expect(
      await screen.findByRole("combobox", { name: "Status" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Agent" })).toBeNull();
  });

  it("keeps the default filters for optional filters saved by an older version", async () => {
    vi.mocked(ipc.getUiPref).mockImplementation(async (key) =>
      key === "filters" ? ["archive"] : null,
    );
    scanSessions.mockResolvedValue(scanOf(makeSession({ title: "A session" })));

    render(<App />);

    expect(
      await screen.findByRole("combobox", { name: "Status" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Agent" })).toBeInTheDocument();
  });

  it("removes a default filter into + Filter and restores the defaults", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "a", title: "Small one", sizeBytes: 1024 }),
        makeSession({ uid: "b", title: "Big one", sizeBytes: 5 * 1024 * 1024 }),
      ),
    );

    render(<App />);
    await screen.findByText("Small one");
    await user.click(screen.getByRole("button", { name: "+ Filter" }));
    expect(
      screen.queryByRole("menuitem", { name: "Restore default filters" }),
    ).toBeNull();
    await user.keyboard("{Escape}");

    await user.type(
      screen.getByRole("spinbutton", { name: "Min size (MB)" }),
      "1",
    );
    expect(rowTitles()).toHaveLength(1);
    await user.click(
      screen.getByRole("button", { name: "Remove the Min size (MB) filter" }),
    );
    expect(
      screen.queryByRole("spinbutton", { name: "Min size (MB)" }),
    ).toBeNull();
    expect(rowTitles()).toHaveLength(2);
    expect(ipc.saveUiPref).toHaveBeenLastCalledWith("shownFilters", [
      "agent",
      "olderThanDays",
      "label",
      "project",
    ]);

    await user.click(screen.getByRole("button", { name: "+ Filter" }));
    expect(
      screen.getByRole("menuitem", { name: "Min size (MB)" }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("menuitem", { name: "Restore default filters" }),
    );
    expect(
      screen.getByRole("spinbutton", { name: "Min size (MB)" }),
    ).toHaveValue(null);
    expect(ipc.saveUiPref).toHaveBeenLastCalledWith("shownFilters", [
      "agent",
      "olderThanDays",
      "minSizeMb",
      "label",
      "project",
    ]);
  });

  it("shows a removed Project filter again when a row narrows to its project", async () => {
    const user = userEvent.setup();
    vi.mocked(ipc.getUiPref).mockImplementation(async (key) =>
      key === "shownFilters" ? ["agent"] : null,
    );
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "a", title: "In app", projectDir: "/work/app" }),
        makeSession({ uid: "b", title: "In other", projectDir: "/work/other" }),
      ),
    );

    render(<App />);
    await screen.findByText("In app");
    await vi.waitFor(() =>
      expect(screen.queryByRole("combobox", { name: "Project" })).toBeNull(),
    );

    await user.click(
      screen.getByRole("button", { name: "Show only sessions in /work/app" }),
    );

    expect(
      screen.getByRole("combobox", { name: "Project" }),
    ).toBeInTheDocument();
    expect(rowTitles()).toEqual(["In app"]);
  });

  it("opens the help dialog", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(scanOf(makeSession()));
    vi.mocked(ipc.agentHelp).mockResolvedValue([]);

    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Help" }));

    expect(
      screen.getByRole("dialog", { name: "How Marduk changes sessions" }),
    ).toBeInTheDocument();
  });

  it("shows project folders relative to home", async () => {
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ projectDir: "/Users/me/Documents/Projects/team/api" }),
      ),
    );

    render(<App />);

    const button = await screen.findByRole("button", {
      name: "Open project folder /Users/me/Documents/Projects/team/api",
    });
    expect(button).toHaveTextContent("~/…/team/api");
  });

  it("opens the project folder from the table", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "u1", projectDir: "/work/app" })),
    );
    openProjectDir.mockRejectedValue(
      "The project folder /work/app no longer exists.",
    );

    render(<App />);
    await user.click(
      await screen.findByRole("button", {
        name: "Open project folder /work/app",
      }),
    );

    expect(openProjectDir).toHaveBeenCalledWith("u1");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "no longer exists",
    );
  });

  it("opens the exact row in the terminal or desktop app and surfaces launch errors", async () => {
    const user = userEvent.setup();
    const resumeSession = vi.mocked(ipc.resumeSession);
    resumeSession
      .mockResolvedValueOnce()
      .mockRejectedValueOnce("Claude Desktop is unavailable.");
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "claude-copy-1",
          title: "Previous conversation",
          canResume: true,
          canResumeDesktop: true,
        }),
      ),
    );

    render(<App />);
    const menu = await screen.findByRole("button", {
      name: "More actions for Previous conversation",
    });
    await user.click(menu);
    await user.click(
      screen.getByRole("menuitem", { name: "Open in Claude Code (terminal)" }),
    );
    expect(resumeSession).toHaveBeenNthCalledWith(1, "claude-copy-1", false);
    await user.click(menu);
    await user.click(
      screen.getByRole("menuitem", { name: "Open in Claude Desktop" }),
    );
    expect(resumeSession).toHaveBeenNthCalledWith(2, "claude-copy-1", true);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Claude Desktop is unavailable.",
    );
  });

  it("does not offer to reopen unsupported sessions", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ title: "Unsupported" })),
    );
    render(<App />);
    await user.click(
      await screen.findByRole("button", {
        name: "More actions for Unsupported",
      }),
    );
    expect(
      screen.queryByRole("menuitem", { name: /^Open (in|parent)/ }),
    ).toBeNull();
  });

  it("filters to a project from the table, and clears it", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "a", title: "API work", projectDir: "/work/api" }),
        makeSession({ uid: "w", title: "Web work", projectDir: "/work/web" }),
      ),
    );

    render(<App />);
    await user.click(
      await screen.findByRole("button", {
        name: "Show only sessions in /work/api",
      }),
    );

    expect(rowTitles()).toEqual(["API work"]);
    expect(screen.getByRole("combobox", { name: "Project" })).toHaveValue(
      "/work/api",
    );
    expect(openProjectDir).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Show every project" }),
    );

    expect(rowTitles()).toHaveLength(2);
  });

  it("groups chats started without a project", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "c1",
          title: "Explain a regex",
          projectDir: "/Users/me/Documents/Codex/2026-11-06/explain",
          projectless: true,
        }),
        makeSession({
          uid: "c2",
          title: "Convert a CSV",
          projectDir: "/Users/me/Documents/Codex/2026-11-05/convert",
          projectless: true,
        }),
        makeSession({ uid: "r", title: "Repo work", projectDir: "/work/app" }),
      ),
    );

    render(<App />);
    expect(
      await screen.findByRole("button", {
        name: "Open chat folder /Users/me/Documents/Codex/2026-11-06/explain",
      }),
    ).toHaveTextContent("No project");

    await user.click(screen.getByRole("combobox", { name: "Project" }));
    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "No project2",
      "/work/app1",
    ]);

    await user.click(options[0]);

    expect(rowTitles().sort()).toEqual(["Convert a CSV", "Explain a regex"]);
    expect(screen.getByRole("combobox", { name: "Project" })).toHaveValue(
      "No project",
    );
  });

  it("picks a project by typing part of its path", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "a",
          title: "API work",
          projectDir: "/Users/me/Projects/api",
        }),
        makeSession({
          uid: "a2",
          title: "API tests",
          projectDir: "/Users/me/Projects/api/tests",
        }),
        makeSession({ uid: "w", title: "Web work", projectDir: "/srv/web" }),
      ),
    );

    render(<App />);
    const input = await screen.findByRole("combobox", { name: "Project" });
    await user.type(input, "~/projects/api");

    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "~/Projects/api1",
      "~/Projects/api/tests1",
    ]);

    await user.keyboard("{Enter}");

    expect(rowTitles().sort()).toEqual(["API tests", "API work"]);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(input).toHaveValue("~/Projects/api");
  });

  it("filters to old sessions", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "old",
          title: "Ancient",
          lastActivity: "2020-01-01T00:00:00Z",
        }),
        makeSession({
          uid: "new",
          title: "Fresh",
          lastActivity: new Date().toISOString(),
        }),
      ),
    );

    render(<App />);
    await user.type(await screen.findByLabelText("Older than (days)"), "30");

    expect(screen.getByText("Ancient")).toBeInTheDocument();
    expect(screen.queryByText("Fresh")).not.toBeInTheDocument();
  });

  it("warns when an agent's scan was incomplete and shows scan errors", async () => {
    scanSessions.mockResolvedValue({
      agents: [
        {
          id: "pi",
          name: "Pi",
          complete: false,
          errors: ["/x: permission denied"],
          sessionCount: 0,
        },
      ],
      sessions: [],
      homeDir: "/Users/me",
    });

    render(<App />);

    expect(
      await screen.findByText(
        /Some Pi sessions couldn't be read: \/x: permission denied/,
      ),
    ).toBeInTheDocument();
  });

  it("nests subagents under their parent and shows orphans at the top level", async () => {
    const user = userEvent.setup();
    vi.mocked(ipc.getColumns).mockResolvedValue({
      widths: {},
      hidden: [],
      shown: ["reasoningEffort"],
    });
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "p",
          id: "p",
          agent: "codex",
          title: "Main thread",
          reasoningEffort: "high",
        }),
        makeSession({
          uid: "g",
          id: "g",
          agent: "codex",
          title: "Guardian review",
          parentId: "p",
          reasoningEffort: "low",
        }),
        makeSession({
          uid: "o",
          id: "o",
          agent: "codex",
          title: "Lost review",
          parentId: "gone",
          parentMissing: true,
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText("Main thread")).toBeInTheDocument();
    expect(
      await screen.findByRole("columnheader", { name: "Reasoning effort" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("row", { name: /Main thread/ })).getByRole(
        "cell",
        {
          name: "high",
        },
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Guardian review")).not.toBeInTheDocument();
    expect(screen.getByText("Lost review")).toBeInTheDocument();
    expect(screen.getByText("Parent deleted")).toBeInTheDocument();

    const expander = screen.getByRole("button", {
      name: "Show 1 subagent session of Main thread",
    });
    await user.click(expander);
    expect(screen.getByText("Guardian review")).toBeInTheDocument();
    expect(
      within(screen.getByRole("row", { name: /Guardian review/ })).getByRole(
        "cell",
        { name: "low" },
      ),
    ).toBeInTheDocument();
    expect(expander).toHaveAttribute("aria-expanded", "true");

    await user.click(
      screen.getByRole("checkbox", { name: "Select all sessions shown" }),
    );
    expect(
      screen.getByRole("group", { name: /^2 selected/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Select Guardian review" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: "Select Lost review" }),
    ).toBeChecked();
  });

  it("shows Claude subagents as unselectable and removes them when their parent is trashed", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "p", id: "p", title: "Main task" }),
        makeSession({
          uid: "s",
          id: "p/agent-a1",
          title: "Research the API · general-purpose",
          files: ["/p/p/subagents/agent-a1.jsonl"],
          parentId: "p",
          deletedWithParent: true,
          partOfParent: true,
          readOnlyReason: "This subagent is part of its parent session.",
        }),
      ),
    );
    previewDelete.mockResolvedValue([
      previewOf({
        uid: "p",
        title: "Main task",
        files: ["/p/p.jsonl", "/p/p"],
      }),
    ]);
    deleteSessions.mockResolvedValue([
      { status: "trashed", uid: "p", files: ["/p/p.jsonl", "/p/p"] },
    ]);

    render(<App />);
    await user.click(
      await screen.findByRole("button", {
        name: "Show 1 subagent session of Main task",
      }),
    );

    expect(
      screen.getByText("Research the API · general-purpose"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", {
        name: "Select Research the API · general-purpose",
      }),
    ).toBeDisabled();
    expect(screen.queryByText("Read-only")).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("checkbox", { name: "Select Main task" }),
    );
    await user.click(screen.getByRole("button", { name: "Delete…" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Move to Trash" }),
    );

    expect(deleteSessions).toHaveBeenCalledWith(
      ["p"],
      expect.any(Function),
      [],
      [],
    );
    expect(
      await screen.findByText(/Moved 1 session to the Trash/),
    ).toBeVisible();
    expect(screen.queryByText("Main task")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Research the API · general-purpose"),
    ).not.toBeInTheDocument();
  });

  it("shows a parent, dimmed and opened, when only its subagent matches the search", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "p",
          id: "p",
          title: "Main thread",
          projectDir: "/a",
        }),
        makeSession({
          uid: "c",
          id: "c",
          title: "Needle review",
          parentId: "p",
          projectDir: "/a",
        }),
      ),
    );

    render(<App />);
    await user.type(await screen.findByLabelText("Search"), "needle");

    expect(screen.getByText("Needle review")).toBeInTheDocument();
    expect(screen.getByText("Main thread").closest("tr")).toHaveClass(
      "context-row",
    );
    expect(screen.getByText(/1 of 2 sessions/)).toBeInTheDocument();
  });

  it("shift-clicking selects or clears the range from the last clicked row, skipping running ones", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "1", title: "One" }),
        makeSession({ uid: "2", title: "Two" }),
        makeSession({ uid: "3", title: "Three", running: true }),
        makeSession({ uid: "4", title: "Four" }),
        makeSession({ uid: "5", title: "Five" }),
      ),
    );

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Two" }),
    );
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("checkbox", { name: "Select Four" }));
    await user.keyboard("{/Shift}");

    const checked = () =>
      ["One", "Two", "Three", "Four", "Five"].filter(
        (name) =>
          (
            screen.getByRole("checkbox", {
              name: `Select ${name}`,
            }) as HTMLInputElement
          ).checked,
      );
    expect(checked()).toEqual(["Two", "Four"]);
    expect(
      screen.getByRole("group", { name: /^2 selected/ }),
    ).toBeInTheDocument();

    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("checkbox", { name: "Select One" }));
    await user.keyboard("{/Shift}");
    expect(checked()).toEqual(["One", "Two", "Four"]);

    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("checkbox", { name: "Select Two" }));
    await user.keyboard("{/Shift}");
    expect(checked()).toEqual(["Four"]);
  });

  it("hides and shows columns from the Columns menu and remembers the choice", async () => {
    const user = userEvent.setup();
    localStorage.clear();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "a", title: "Alpha", agentName: "Codex" })),
    );

    const { unmount } = render(<App />);
    expect(
      await screen.findByRole("columnheader", { name: /Agent/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Columns ▾" }));
    await user.click(screen.getByRole("checkbox", { name: "Agent" }));

    expect(
      screen.queryByRole("columnheader", { name: /Agent/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Codex")).not.toBeInTheDocument();
    unmount();

    render(<App />);
    await screen.findByText("Alpha");
    expect(
      screen.queryByRole("columnheader", { name: /Agent/ }),
    ).not.toBeInTheDocument();
    localStorage.clear();
  });

  it("resizes columns by dragging or with the arrow keys, and resets on double-click", async () => {
    const user = userEvent.setup();
    localStorage.clear();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "a", title: "Alpha" })),
    );

    render(<App />);
    const handle = await screen.findByRole("separator", {
      name: "Resize Project column",
    });
    const width = () => Number(handle.getAttribute("aria-valuenow"));
    const initial = width();

    handle.focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(width()).toBe(initial + 32);

    fireEvent.pointerDown(handle, { clientX: 100 });
    fireEvent.pointerMove(window, { clientX: 150 });
    fireEvent.pointerUp(window);
    expect(width()).toBe(initial + 82);
    expect(
      JSON.parse(localStorage.getItem("marduk.columns")!).widths.project,
    ).toBe(initial + 82);

    await user.dblClick(handle);
    expect(width()).toBe(initial);
    localStorage.clear();
  });

  it("shows a centered spinner while scanning, over the table on rescans", async () => {
    const user = userEvent.setup();
    let finish: (value: ScanResponse) => void = () => {};
    scanSessions.mockReturnValueOnce(
      new Promise((resolve) => (finish = resolve)),
    );

    render(<App />);

    expect(screen.getByRole("status")).toHaveTextContent("Scanning sessions…");
    finish(scanOf(makeSession({ uid: "u1", title: "Loaded" })));
    expect(await screen.findByText("Loaded")).toBeInTheDocument();
    expect(screen.queryByText("Scanning sessions…")).not.toBeInTheDocument();

    scanSessions.mockReturnValueOnce(
      new Promise((resolve) => (finish = resolve)),
    );
    await user.click(screen.getByRole("button", { name: "Rescan" }));
    expect(screen.getByText("Scanning sessions…")).toBeInTheDocument();
    expect(screen.getByText("Loaded")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rescan" })).toBeDisabled();
    finish(scanOf(makeSession({ uid: "u1", title: "Loaded" })));
    expect(await screen.findByRole("button", { name: "Rescan" })).toBeEnabled();
  });

  it("translates the scanning message when the language loads mid-scan", () => {
    scanSessions.mockReturnValueOnce(new Promise(() => {}));
    const inLocale = (locale: "de" | "en") => (
      <I18nContext.Provider value={makeI18n(locale, locale, () => {})}>
        <App />
      </I18nContext.Provider>
    );

    const { rerender } = render(inLocale("de"));
    expect(screen.queryByText("Scanning sessions…")).not.toBeInTheDocument();
    rerender(inLocale("en"));

    expect(screen.getByText("Scanning sessions…")).toBeInTheDocument();
  });

  it("shows a progress bar with the agent being scanned once progress arrives", async () => {
    let report: (progress: {
      done: number;
      total: number;
      agent: string;
    }) => void = () => {};
    let finish: (value: ScanResponse) => void = () => {};
    scanSessions.mockImplementationOnce((onProgress) => {
      report = onProgress!;
      return new Promise((resolve) => (finish = resolve));
    });

    render(<App />);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();

    act(() => report({ done: 50, total: 200, agent: "Codex" }));

    expect(
      screen.getByRole("progressbar", { name: "Scan progress" }),
    ).toHaveAttribute("value", "25");
    expect(screen.getByText(/Scanning Codex… 25%/)).toBeInTheDocument();
    finish(scanOf(makeSession({ uid: "u1", title: "Loaded" })));
    expect(await screen.findByText("Loaded")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("shows archive progress while the agent's command runs", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "a",
          title: "Live",
          agent: "codex",
          canArchive: true,
        }),
        makeSession({
          uid: "b",
          title: "Also",
          agent: "codex",
          canArchive: true,
        }),
      ),
    );
    let report: (progress: { done: number; total: number }) => void = () => {};
    let finish: (value: ArchiveResult[]) => void = () => {};
    toggleArchive.mockImplementationOnce((_uids, onProgress) => {
      report = onProgress!;
      return new Promise((resolve) => (finish = resolve));
    });

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", {
        name: "Select all sessions shown",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Archive 2" }));
    act(() => report({ done: 1, total: 2 }));

    expect(
      screen.getByRole("progressbar", { name: "Archive progress" }),
    ).toHaveAttribute("value", "50");
    expect(screen.getByText(/Updating archive… 50%/)).toBeInTheDocument();
    finish([]);
    expect(await screen.findByText("Live")).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument(),
    );
  });

  it("shows delete progress in the dialog, counting the follow-up memory trash", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(makeSession({ uid: "u1", title: "Old work" })),
    );
    previewDelete.mockResolvedValue([
      previewOf({ uid: "u1", title: "Old work" }),
    ]);
    vi.mocked(ipc.memoryLeftBehind).mockResolvedValue([memoryStore({})]);
    let report: (progress: { done: number; total: number }) => void = () => {};
    let finish: (value: DeleteResult[]) => void = () => {};
    deleteSessions.mockImplementationOnce((_uids, onProgress) => {
      report = onProgress!;
      return new Promise((resolve) => (finish = resolve));
    });
    let finishMemory: () => void = () => {};
    vi.mocked(ipc.trashMemory).mockImplementationOnce(
      () => new Promise((resolve) => (finishMemory = () => resolve())),
    );

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Old work" }),
    );
    await user.click(screen.getByRole("button", { name: "Delete…" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("checkbox", { name: /memory for ~\/old/ }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Move to Trash" }),
    );

    const bar = within(dialog).getByRole("progressbar", {
      name: "Delete progress",
    });
    expect(bar).toHaveAttribute("max", "2");
    expect(bar).toHaveAttribute("value", "0");
    expect(within(dialog).getByText("0%")).toBeInTheDocument();
    act(() => report({ done: 1, total: 1 }));
    expect(bar).toHaveAttribute("value", "1");
    expect(within(dialog).getByText("50%")).toBeInTheDocument();
    finish([{ status: "trashed", uid: "u1", files: [] }]);
    await vi.waitFor(() => expect(ipc.trashMemory).toHaveBeenCalled());
    finishMemory();
    expect(
      await screen.findByText(/Moved 1 session to the Trash/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("shows an error when scanning fails", async () => {
    scanSessions.mockRejectedValue("boom");

    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent("boom");
  });
  it("groups session actions behind a selection, and clears it", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "a", title: "Alpha", sizeBytes: 1024 }),
        makeSession({
          uid: "b",
          title: "Beta",
          sizeBytes: 2048,
          readOnlyReason: "Needs the agent's CLI",
          canArchive: true,
        }),
      ),
    );

    render(<App />);
    expect(await screen.findByText("Alpha")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /selected/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();

    await user.click(screen.getByRole("checkbox", { name: "Select Alpha" }));
    await user.click(screen.getByRole("checkbox", { name: "Select Beta" }));

    const group = screen.getByRole("group", { name: /^2 selected/ });
    expect(group).toHaveTextContent("2 selected · 3.0 KB");
    expect(
      within(group).getByRole("button", { name: "Delete 1 (1.0 KB)…" }),
    ).toBeInTheDocument();
    expect(
      within(group).getByRole("button", { name: "Archive 1" }),
    ).toBeInTheDocument();

    await user.click(
      within(group).getByRole("button", { name: "Clear selection" }),
    );
    expect(screen.queryByRole("group", { name: /selected/ })).toBeNull();
    expect(
      screen.getByRole("checkbox", { name: "Select Alpha" }),
    ).not.toBeChecked();
  });

  it("copies a session's ID and shows its file from the row menu", async () => {
    const user = userEvent.setup();
    revealSessionFile.mockResolvedValue();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "a",
          id: "abc-123",
          title: "Alpha",
          files: ["/p/abc-123.jsonl"],
        }),
      ),
    );

    render(<App />);
    await user.click(
      await screen.findByRole("button", { name: "More actions for Alpha" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Copy session ID" }));
    expect(await navigator.clipboard.readText()).toBe("abc-123");
    expect(screen.queryByRole("menu")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "More actions for Alpha" }),
    );
    fireEvent.scroll(window);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "More actions for Alpha" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Show in folder" }));
    expect(revealSessionFile).toHaveBeenCalledWith("/p/abc-123.jsonl");
  });

  it("opens the row actions menu on right-click, including for read-only sessions", async () => {
    const user = userEvent.setup();
    revealSessionFile.mockResolvedValue();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({
          uid: "ro",
          id: "jb-456",
          agent: "jetbrains-air",
          agentName: "JetBrains Air",
          title: "Old JetBrains chat",
          files: ["/jb/events.jsonl"],
          readOnlyReason: "Managed in IntelliJ",
        }),
      ),
    );

    render(<App />);
    const row = (await screen.findByText("Old JetBrains chat")).closest("tr")!;

    fireEvent.contextMenu(row, { clientX: 120, clientY: 80 });
    await user.click(screen.getByRole("menuitem", { name: "Show in folder" }));
    expect(revealSessionFile).toHaveBeenCalledWith("/jb/events.jsonl");
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.contextMenu(row, { clientX: 120, clientY: 80 });
    await user.click(screen.getByRole("menuitem", { name: "Copy session ID" }));
    expect(await navigator.clipboard.readText()).toBe("jb-456");
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.contextMenu(row, { clientX: 120, clientY: 80 });
    await user.click(screen.getByRole("menuitem", { name: "Files…" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
    await user.keyboard("{Escape}");

    await user.click(
      screen.getByRole("button", {
        name: "More actions for Old JetBrains chat",
      }),
    );
    fireEvent.contextMenu(row, { clientX: 120, clientY: 80 });
    expect(screen.getAllByRole("menu")).toHaveLength(1);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("deletes a parent's Guardian reviews with it, since Codex leaves them behind", async () => {
    const user = userEvent.setup();
    scanSessions.mockResolvedValue(
      scanOf(
        makeSession({ uid: "p", id: "p", agent: "codex", title: "Main" }),
        makeSession({
          uid: "s",
          id: "s",
          agent: "codex",
          title: "Spawned",
          parentId: "p",
          deletedWithParent: true,
        }),
        makeSession({
          uid: "r",
          id: "r",
          agent: "codex",
          title: "Review",
          parentId: "p",
        }),
      ),
    );
    previewDelete.mockResolvedValue([]);

    render(<App />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Select Main" }),
    );
    await user.click(screen.getByRole("button", { name: /^Delete 2 / }));

    expect(previewDelete).toHaveBeenCalledWith(["p", "r"]);
  });
});
