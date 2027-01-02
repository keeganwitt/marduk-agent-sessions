use std::collections::HashMap;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant, SystemTime};

use crate::adapter::{AgentAdapter, DeletePlan, ScanProgress};
use crate::delete::{self, ArchiveOutcome, DeleteBackend, DeleteOutcome, PlannedDelete};
use crate::legacy::{LegacyDeleteOutcome, LegacyFolder, LegacyScanner, LegacyState};
use crate::resume::{ResumeLaunch, ResumeMode, ResumeTarget};
use crate::session::{Fingerprint, Session};

mod workspaces;
pub use workspaces::{OrphanWorkspace, WorkspaceResults};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ScanStatus {
    pub done: u64,
    pub total: u64,
    /// The agent being scanned, empty once the scan has finished.
    pub agent: &'static str,
}

/// How far a delete or archive of `total` sessions has got.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TaskProgress {
    pub done: usize,
    pub total: usize,
}

struct TaskCounter<'a> {
    total: usize,
    done: std::cell::Cell<usize>,
    report: &'a dyn Fn(TaskProgress),
}

impl<'a> TaskCounter<'a> {
    fn start(total: usize, report: &'a dyn Fn(TaskProgress)) -> Self {
        report(TaskProgress { done: 0, total });
        Self {
            total,
            done: std::cell::Cell::new(0),
            report,
        }
    }

    fn advance(&self) {
        let done = self.done.get() + 1;
        self.done.set(done);
        (self.report)(TaskProgress {
            done,
            total: self.total,
        });
    }
}

const REPORT_INTERVAL: Duration = Duration::from_millis(50);

/// One agent's share of the overall progress, capped at its estimate.
struct ProgressTracker<'a> {
    base: u64,
    cap: u64,
    total: u64,
    agent: &'static str,
    done: AtomicU64,
    last_report: Mutex<Instant>,
    report: &'a (dyn Fn(ScanStatus) + Sync),
}

impl ScanProgress for ProgressTracker<'_> {
    fn advance(&self, bytes: u64) {
        let done = self
            .done
            .fetch_add(bytes, Ordering::Relaxed)
            .saturating_add(bytes);
        let mut last = self.last_report.lock().unwrap();
        if last.elapsed() >= REPORT_INTERVAL {
            *last = Instant::now();
            (self.report)(ScanStatus {
                done: self.base + done.min(self.cap),
                total: self.total,
                agent: self.agent,
            });
        }
    }
}

pub struct AgentScan {
    pub agent: &'static str,
    pub display_name: &'static str,
    pub complete: bool,
    pub errors: Vec<String>,
    pub sessions: Vec<Session>,
}

pub struct Preview {
    pub uid: String,
    pub session: Option<Session>,
    pub result: Result<PlannedDelete, String>,
    pub workspace_folder: Option<std::path::PathBuf>,
}

pub struct AgentHelp {
    pub id: &'static str,
    pub name: &'static str,
    pub roots: Vec<std::path::PathBuf>,
    pub mechanics: crate::adapter::Mechanics,
}

/// Holds the adapters and the most recent scan. Deletes are resolved by uid against that
/// scan, so callers never supply file paths.
pub struct Catalog {
    adapters: Vec<Box<dyn AgentAdapter>>,
    running_window: Duration,
    snapshot: Mutex<HashMap<String, (usize, Session)>>,
    filesystem_previews: Mutex<HashMap<String, FilesystemDeletePreview>>,
    workspaces: Mutex<workspaces::WorkspacePreviews>,
    legacy_scanner: LegacyScanner,
    legacy: Mutex<LegacyState>,
}

struct FilesystemDeletePreview {
    fingerprint: Fingerprint,
    files: delete::FilesystemDelete,
}

/// Unique per stored copy of a session, unlike `Session::key`, which two copies share.
/// Includes the id because database-backed agents keep every session in one file.
pub fn uid(session: &Session) -> String {
    session_uid(session.agent, &session.primary_file, &session.id)
}

fn session_uid(agent: &str, file: &std::path::Path, id: &str) -> String {
    format!("{agent}:{}#{id}", file.to_string_lossy())
}

fn embedded_parent_uid(session: &Session) -> Option<String> {
    let parent_id = session.parent_id.as_deref()?;
    let parent_file = session
        .primary_file
        .parent()?
        .parent()?
        .with_file_name(format!("{parent_id}.jsonl"));
    Some(session_uid(session.agent, &parent_file, parent_id))
}

fn checked_project_dir(session: &Session) -> Result<std::path::PathBuf, String> {
    let dir = session
        .project_dir
        .as_ref()
        .map(std::path::PathBuf::from)
        .ok_or_else(|| "This session doesn't record its project folder.".to_string())?;
    if dir.is_dir() {
        Ok(dir)
    } else {
        Err(format!(
            "The project folder {} no longer exists.",
            dir.display()
        ))
    }
}

impl Catalog {
    pub fn new(adapters: Vec<Box<dyn AgentAdapter>>, running_window: Duration) -> Self {
        Self {
            adapters,
            running_window,
            snapshot: Mutex::new(HashMap::new()),
            filesystem_previews: Mutex::default(),
            workspaces: Mutex::default(),
            legacy_scanner: LegacyScanner::from_env(),
            legacy: Mutex::default(),
        }
    }

    pub fn with_legacy_scanner(mut self, scanner: LegacyScanner) -> Self {
        self.legacy_scanner = scanner;
        self
    }

    pub fn legacy_count(&self) -> usize {
        self.legacy_scanner.count()
    }

    pub fn preview_legacy_data(&self, now: SystemTime) -> Vec<LegacyFolder> {
        self.legacy
            .lock()
            .unwrap()
            .preview(&self.legacy_scanner, now, self.running_window)
    }

    pub fn delete_legacy_data(
        &self,
        ids: &[String],
        permanent: bool,
        backend: &dyn DeleteBackend,
        now: SystemTime,
    ) -> Vec<(String, LegacyDeleteOutcome)> {
        self.legacy
            .lock()
            .unwrap()
            .delete(ids, permanent, backend, now, self.running_window)
    }

    pub fn owns_legacy_path(&self, path: &std::path::Path) -> bool {
        self.legacy.lock().unwrap().owns_path(path)
    }

    pub fn running_window(&self) -> Duration {
        self.running_window
    }

    pub fn scan(&self) -> Vec<AgentScan> {
        self.scan_with_progress(&|_| {})
    }

    /// Scans every agent, reporting progress against a total measured before any parsing,
    /// so it only moves forward and reaches `total` exactly when the scan finishes.
    pub fn scan_with_progress(&self, report: &(dyn Fn(ScanStatus) + Sync)) -> Vec<AgentScan> {
        let estimates: Vec<u64> = self
            .adapters
            .iter()
            .map(|adapter| adapter.estimate_scan_bytes())
            .collect();
        let total = estimates.iter().sum();
        let mut base = 0;
        let mut snapshot = HashMap::new();
        let mut scans = Vec::new();
        for (index, adapter) in self.adapters.iter().enumerate() {
            report(ScanStatus {
                done: base,
                total,
                agent: adapter.display_name(),
            });
            let tracker = ProgressTracker {
                base,
                cap: estimates[index],
                total,
                agent: adapter.display_name(),
                done: AtomicU64::new(0),
                last_report: Mutex::new(Instant::now()),
                report,
            };
            let result = adapter.scan_with(&tracker);
            base += estimates[index];
            for session in &result.sessions {
                snapshot.insert(uid(session), (index, session.clone()));
            }
            scans.push(AgentScan {
                agent: adapter.id(),
                display_name: adapter.display_name(),
                complete: result.complete,
                errors: result.errors,
                sessions: result.sessions,
            });
        }
        report(ScanStatus {
            done: total,
            total,
            agent: "",
        });
        *self.snapshot.lock().unwrap() = snapshot;
        scans
    }

    /// Each CLI-dependent agent's CLI, re-resolved so a changed setting shows immediately.
    pub fn cli_status(&self) -> Vec<(&'static str, &'static str, crate::agents::cli::CliInfo)> {
        self.adapters
            .iter()
            .filter_map(|adapter| {
                let cli = adapter.cli()?;
                cli.refresh();
                Some((adapter.id(), adapter.display_name(), cli.info()))
            })
            .collect()
    }

    /// Every agent with the folders it's read from and how its sessions are deleted and
    /// archived, for the help dialog.
    pub fn agent_help(&self) -> Vec<AgentHelp> {
        self.adapters
            .iter()
            .map(|adapter| AgentHelp {
                id: adapter.id(),
                name: adapter.display_name(),
                roots: adapter.roots(),
                mechanics: adapter.mechanics(),
            })
            .collect()
    }

    /// Each adapter's sessions from the last scan.
    fn sessions_by_adapter(&self) -> Vec<Vec<Session>> {
        let mut sessions = vec![Vec::new(); self.adapters.len()];
        for (index, session) in self.snapshot.lock().unwrap().values() {
            sessions[*index].push(session.clone());
        }
        sessions
    }

    /// Every agent's memory, judged against the last scan.
    pub fn memory(&self) -> Vec<crate::memory::MemoryStore> {
        let sessions = self.sessions_by_adapter();
        self.adapters
            .iter()
            .zip(&sessions)
            .flat_map(|(adapter, sessions)| adapter.memory(sessions))
            .collect()
    }

    /// Memory no session would use once `uids` are deleted, offered for deletion with them.
    pub fn memory_left_behind(&self, uids: &[String]) -> Vec<crate::memory::MemoryStore> {
        self.left_behind(uids, |adapter, deleting, all| {
            adapter.memory_left_behind(deleting, all)
        })
    }

    /// Projects whose last sessions are among `uids`, which the agent's own command could
    /// purge after the delete.
    pub fn purges_left_behind(&self, uids: &[String]) -> Vec<crate::adapter::ProjectPurge> {
        self.left_behind(uids, |adapter, deleting, all| {
            adapter.purges_left_behind(deleting, all)
        })
    }

    /// Runs `find` for each agent with sessions among `uids`, with those sessions and all of
    /// the agent's sessions from the last scan.
    fn left_behind<T>(
        &self,
        uids: &[String],
        find: impl Fn(&dyn AgentAdapter, &[&Session], &[Session]) -> Vec<T>,
    ) -> Vec<T> {
        let snapshot = self.snapshot.lock().unwrap().clone();
        let sessions = self.sessions_by_adapter();
        self.adapters
            .iter()
            .enumerate()
            .flat_map(|(index, adapter)| {
                let deleting: Vec<&Session> = uids
                    .iter()
                    .filter_map(|uid| snapshot.get(uid))
                    .filter(|(owner, _)| *owner == index)
                    .map(|(_, session)| session)
                    .collect();
                if deleting.is_empty() {
                    Vec::new()
                } else {
                    find(adapter.as_ref(), &deleting, &sessions[index])
                }
            })
            .collect()
    }

    /// Purges a project with its agent's own command, once none of its sessions are left.
    /// Returns the command line that ran.
    pub fn purge_project(
        &self,
        agent: &str,
        folder: &std::path::Path,
        backend: &dyn DeleteBackend,
    ) -> Result<String, String> {
        let adapter = self
            .adapters
            .iter()
            .find(|adapter| adapter.id() == agent)
            .ok_or_else(|| format!("Unknown agent {agent}."))?;
        adapter.purge_project(folder, backend)
    }

    /// The text of a memory file, if some agent owns it.
    pub fn read_memory_file(&self, path: &std::path::Path) -> Result<String, String> {
        const LIMIT: u64 = 2 * 1024 * 1024;
        if !self
            .adapters
            .iter()
            .any(|adapter| adapter.owns_memory_file(path))
        {
            return Err(format!("{} isn't an agent memory file.", path.display()));
        }
        if crate::memory::size(path) > LIMIT {
            return Err(format!("{} is too large to show.", path.display()));
        }
        std::fs::read_to_string(path).map_err(|error| format!("{}: {error}", path.display()))
    }

    /// Moves a whole memory folder to the Trash. With `only_if_unused`, refuses a folder
    /// whose sessions haven't all been deleted, as when it's offered alongside a delete.
    pub fn trash_memory(
        &self,
        folder: &std::path::Path,
        only_if_unused: bool,
        backend: &dyn DeleteBackend,
    ) -> Result<(), String> {
        let Some(adapter) = self
            .adapters
            .iter()
            .find(|adapter| adapter.owns_memory_folder(folder))
        else {
            return Err(format!(
                "{} isn't a memory folder Marduk can remove.",
                folder.display()
            ));
        };
        if only_if_unused && adapter.memory_in_use(folder) {
            return Err(format!(
                "{} is still used by sessions in its project.",
                folder.display()
            ));
        }
        backend.trash(&[folder.to_path_buf()])
    }

    pub fn display_name(&self, agent: &str) -> &'static str {
        self.adapters
            .iter()
            .find(|adapter| adapter.id() == agent)
            .map_or("Unknown", |adapter| adapter.display_name())
    }

    fn adapter_for(&self, session: &Session) -> Option<&dyn AgentAdapter> {
        self.adapters
            .iter()
            .find(|adapter| adapter.id() == session.agent)
            .map(|adapter| adapter.as_ref())
    }

    pub fn delete_plan(&self, session: &Session) -> Option<DeletePlan> {
        self.adapter_for(session)
            .map(|adapter| adapter.delete_plan(session))
    }

    pub fn can_archive(&self, session: &Session) -> bool {
        self.adapter_for(session)
            .is_some_and(|adapter| adapter.archive_command(session).is_some())
    }

    pub fn can_resume(&self, session: &Session, mode: ResumeMode) -> bool {
        if session.part_of_parent {
            return embedded_parent_uid(session)
                .and_then(|uid| {
                    let snapshot = self.snapshot.lock().unwrap();
                    let (index, parent) = snapshot.get(&uid)?;
                    self.adapters[*index].resume_target(parent, mode)
                })
                .is_some();
        }
        self.adapter_for(session)
            .is_some_and(|adapter| adapter.resume_target(session, mode).is_some())
    }

    pub fn resume(&self, uid: &str, mode: ResumeMode) -> Result<ResumeLaunch, String> {
        let (index, session) = {
            let snapshot = self.snapshot.lock().unwrap();
            let (index, session) = snapshot.get(uid).ok_or_else(not_found)?;
            if session.part_of_parent {
                let uid = embedded_parent_uid(session).ok_or_else(not_found)?;
                snapshot
                    .get(&uid)
                    .ok_or("The parent session is missing. Refresh the session list.")?
                    .clone()
            } else {
                (*index, session.clone())
            }
        };
        let adapter = &self.adapters[index];
        let target = adapter
            .resume_target(&session, mode)
            .ok_or("This session cannot be reopened in that interface.")?;
        if !adapter.owns_resume_source(&session) {
            return Err("The session is missing or outside the agent's session storage. Refresh the session list.".into());
        }
        adapter.fingerprint(&session).map_err(|error| {
            format!(
                "Couldn't verify that the session still exists. Refresh the session list. {error}"
            )
        })?;
        match target {
            ResumeTarget::Url(url) => Ok(ResumeLaunch::Url(url)),
            ResumeTarget::Cli { args, env } => {
                let cwd = checked_project_dir(&session)?;
                if !cwd.is_absolute() {
                    return Err("This session doesn't record an absolute project folder.".into());
                }
                let cli = adapter.cli().ok_or("This agent has no configured CLI.")?;
                cli.refresh();
                let program = cli
                    .path()
                    .filter(|path| path.is_absolute() && crate::agents::cli::is_executable(path))
                    .ok_or_else(|| {
                        cli.missing_reason(adapter.display_name(), "reopen this session")
                    })?;
                Ok(ResumeLaunch::Cli {
                    program,
                    args,
                    cwd,
                    env,
                })
            }
        }
    }

    pub fn preview(&self, uids: &[String], now: SystemTime) -> Vec<Preview> {
        let snapshot = self.snapshot.lock().unwrap();
        let selected: std::collections::HashSet<(&str, &str)> = uids
            .iter()
            .filter_map(|uid| snapshot.get(uid))
            .map(|(_, session)| (session.agent, session.id.as_str()))
            .collect();
        let mut items: Vec<_> =
            uids.iter()
                .map(|uid| match snapshot.get(uid) {
                    Some((_, session))
                        if deleted_with_selected_ancestor(&snapshot, session, &selected) =>
                    {
                        Preview {
                            uid: uid.clone(),
                            session: Some(session.clone()),
                            workspace_folder: None,
                            result: Err(
                                "Deleted along with its parent session, which is also selected."
                                    .to_string(),
                            ),
                        }
                    }
                    None => Preview {
                        uid: uid.clone(),
                        session: None,
                        workspace_folder: None,
                        result: Err(not_found()),
                    },
                    Some((index, session)) => {
                        let adapter = self.adapters[*index].as_ref();
                        let result = delete::preflight(adapter, session, now, self.running_window)
                            .map(|mut plan| {
                                if plan.warning.is_none() {
                                    plan.warning = descendants_warning(
                                        &snapshot,
                                        session,
                                        adapter.display_name(),
                                        plan.is_permanent(),
                                    );
                                }
                                plan
                            });
                        Preview {
                            uid: uid.clone(),
                            session: Some(session.clone()),
                            workspace_folder: None,
                            result,
                        }
                    }
                })
                .collect();
        *self.filesystem_previews.lock().unwrap() = items
            .iter()
            .filter_map(|item| {
                let session = item.session.as_ref()?;
                let plan = item.result.as_ref().ok()?;
                if plan.is_permanent() {
                    return None;
                }
                let files = delete::FilesystemDelete::capture(&plan.files).ok()?;
                Some((
                    item.uid.clone(),
                    FilesystemDeletePreview {
                        fingerprint: session.fingerprint,
                        files,
                    },
                ))
            })
            .collect();
        drop(snapshot);
        self.preview_session_workspaces(&mut items);
        items
    }

    pub fn delete(
        &self,
        uids: &[String],
        backend: &dyn DeleteBackend,
        now: SystemTime,
    ) -> Vec<(String, DeleteOutcome)> {
        self.delete_with_progress(uids, backend, now, &|_| {})
    }

    /// Deletes like [`Catalog::delete`], reporting how many sessions are finished before the
    /// first and after each one.
    pub fn delete_with_progress(
        &self,
        uids: &[String],
        backend: &dyn DeleteBackend,
        now: SystemTime,
        report: &dyn Fn(TaskProgress),
    ) -> Vec<(String, DeleteOutcome)> {
        self.delete_confirmed_with_progress(uids, &[], backend, now, report)
    }

    fn delete_confirmed_with_progress(
        &self,
        uids: &[String],
        permanent_filesystem_uids: &[String],
        backend: &dyn DeleteBackend,
        now: SystemTime,
        report: &dyn Fn(TaskProgress),
    ) -> Vec<(String, DeleteOutcome)> {
        let mut snapshot = self.snapshot.lock().unwrap();
        let mut previews = self.filesystem_previews.lock().unwrap();
        let progress = TaskCounter::start(uids.len(), report);
        uids.iter()
            .map(|uid| {
                let preview = previews.remove(uid);
                let outcome = match snapshot.get(uid) {
                    None => DeleteOutcome::Refused {
                        reason: not_found(),
                    },
                    Some((index, session)) if permanent_filesystem_uids.contains(uid) => {
                        match preview.filter(|preview| preview.fingerprint == session.fingerprint) {
                            Some(preview) => delete::execute_with_confirmation(
                                self.adapters[*index].as_ref(),
                                session,
                                backend,
                                now,
                                self.running_window,
                                Some(&preview.files),
                            ),
                            None => DeleteOutcome::Refused {
                                reason:
                                    "Preview this session again before deleting it permanently."
                                        .into(),
                            },
                        }
                    }
                    Some((index, session)) => delete::execute(
                        self.adapters[*index].as_ref(),
                        session,
                        backend,
                        now,
                        self.running_window,
                    ),
                };
                if matches!(
                    outcome,
                    DeleteOutcome::Trashed { .. }
                        | DeleteOutcome::DeletedPermanently { .. }
                        | DeleteOutcome::DeletedByAgent { .. }
                ) {
                    snapshot.remove(uid);
                }
                if let DeleteOutcome::Trashed { files }
                | DeleteOutcome::DeletedPermanently { files } = &outcome
                {
                    snapshot.retain(|_, (_, session)| {
                        !session.part_of_parent
                            || !files
                                .iter()
                                .any(|path| session.primary_file.starts_with(path))
                    });
                }
                progress.advance();
                (uid.clone(), outcome)
            })
            .collect()
    }

    /// The project folder a scanned session was run in, if it still exists.
    pub fn project_dir(&self, uid: &str) -> Result<std::path::PathBuf, String> {
        let snapshot = self.snapshot.lock().unwrap();
        let (_, session) = snapshot.get(uid).ok_or_else(not_found)?;
        checked_project_dir(session)
    }

    /// The path-independent `Session::key` of a scanned session.
    pub fn key_of(&self, uid: &str) -> Option<String> {
        self.snapshot
            .lock()
            .unwrap()
            .get(uid)
            .map(|(_, session)| session.key())
    }

    pub fn transcript(&self, uid: &str) -> Result<crate::transcript::Transcript, String> {
        let (index, session) = self
            .snapshot
            .lock()
            .unwrap()
            .get(uid)
            .cloned()
            .ok_or_else(not_found)?;
        self.adapters[index]
            .transcript(&session)
            .map_err(|error| format!("Couldn't read {}: {error}", session.primary_file.display()))
    }

    /// True when `path` is one of the files of a session in the current scan. Lets the UI
    /// reveal session files without being able to point at arbitrary paths.
    pub fn owns_path(&self, path: &std::path::Path) -> bool {
        self.snapshot.lock().unwrap().values().any(|(_, session)| {
            session.primary_file == path || session.files.iter().any(|file| file == path)
        })
    }

    /// Archives or unarchives each session with its agent's own command. Moved sessions
    /// leave the snapshot, so callers should rescan to see them at their new location.
    pub fn toggle_archive(
        &self,
        uids: &[String],
        backend: &dyn DeleteBackend,
        now: SystemTime,
    ) -> Vec<(String, ArchiveOutcome)> {
        self.toggle_archive_with_progress(uids, backend, now, &|_| {})
    }

    /// Archives like [`Catalog::toggle_archive`], reporting how many sessions are finished
    /// before the first and after each one.
    pub fn toggle_archive_with_progress(
        &self,
        uids: &[String],
        backend: &dyn DeleteBackend,
        now: SystemTime,
        report: &dyn Fn(TaskProgress),
    ) -> Vec<(String, ArchiveOutcome)> {
        let mut snapshot = self.snapshot.lock().unwrap();
        let progress = TaskCounter::start(uids.len(), report);
        uids.iter()
            .map(|uid| {
                let outcome = match snapshot.get(uid) {
                    None => ArchiveOutcome::Refused {
                        reason: not_found(),
                    },
                    Some((index, session)) => delete::toggle_archive(
                        self.adapters[*index].as_ref(),
                        session,
                        backend,
                        now,
                        self.running_window,
                    ),
                };
                if matches!(outcome, ArchiveOutcome::Done { .. }) {
                    snapshot.remove(uid);
                }
                progress.advance();
                (uid.clone(), outcome)
            })
            .collect()
    }
}

/// True when `session` will go with a selected ancestor: each link up to that ancestor is
/// one the agent deletes along with its parent.
fn deleted_with_selected_ancestor(
    snapshot: &HashMap<String, (usize, Session)>,
    session: &Session,
    selected: &std::collections::HashSet<(&str, &str)>,
) -> bool {
    let by_id = |id: &str| {
        snapshot
            .values()
            .map(|(_, candidate)| candidate)
            .find(|candidate| candidate.agent == session.agent && candidate.id == id)
    };
    let mut current = session;
    let mut seen = std::collections::HashSet::new();
    while current.deleted_with_parent
        && let Some(parent_id) = current.parent_id.as_deref()
        && seen.insert(parent_id.to_string())
    {
        if selected.contains(&(session.agent, parent_id)) {
            return true;
        }
        match by_id(parent_id) {
            Some(parent) => current = parent,
            None => return false,
        }
    }
    false
}

/// Sessions the agent's delete of `session` will also remove, counted from the scan
/// (children, grandchildren, …) for agents whose adapter doesn't say so itself.
fn descendants_warning(
    snapshot: &HashMap<String, (usize, Session)>,
    session: &Session,
    agent_name: &str,
    permanent: bool,
) -> Option<String> {
    let mut pending = vec![session.id.clone()];
    let mut seen = std::collections::HashSet::from([session.id.clone()]);
    let mut count = 0usize;
    while let Some(parent) = pending.pop() {
        for (_, child) in snapshot.values() {
            if child.agent == session.agent
                && child.deleted_with_parent
                && child.parent_id.as_deref() == Some(parent.as_str())
                && seen.insert(child.id.clone())
            {
                count += 1;
                pending.push(child.id.clone());
            }
        }
    }
    let sessions = if count == 1 { "session" } else { "sessions" };
    (count > 0).then(|| {
        if permanent {
            format!(
                "{agent_name} also deletes {count} subagent {sessions} that this session started."
            )
        } else {
            format!("This also removes its {count} subagent {sessions}.")
        }
    })
}

fn not_found() -> String {
    "This session is not in the current scan. Rescan and try again.".to_string()
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use crate::agents::pi::PiAdapter;

    struct NoopTrash;
    impl DeleteBackend for NoopTrash {
        fn trash(&self, _paths: &[std::path::PathBuf]) -> Result<(), String> {
            Ok(())
        }
        fn run(&self, _command: &crate::adapter::AgentCommand) -> Result<(), String> {
            Ok(())
        }
    }

    fn catalog_with_old_pi_session() -> (tempfile::TempDir, Catalog) {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("--p--");
        fs::create_dir(&dir).unwrap();
        let file = dir.join("t_abc.jsonl");
        fs::write(&file, r#"{"type":"session","id":"abc"}"#).unwrap();
        let old = fs::FileTimes::new().set_modified(SystemTime::now() - Duration::from_secs(3600));
        fs::set_times(&file, old).unwrap();
        let catalog = Catalog::new(
            vec![Box::new(PiAdapter::new(root.path().to_path_buf()))],
            Duration::from_secs(60),
        );
        (root, catalog)
    }

    #[test]
    fn scan_then_delete_by_uid_removes_from_snapshot() {
        let (_root, catalog) = catalog_with_old_pi_session();
        let scans = catalog.scan();
        let id = uid(&scans[0].sessions[0]);

        let first = catalog.delete(std::slice::from_ref(&id), &NoopTrash, SystemTime::now());
        assert!(matches!(first[0].1, DeleteOutcome::Trashed { .. }));

        let second = catalog.delete(&[id], &NoopTrash, SystemTime::now());
        assert!(
            matches!(&second[0].1, DeleteOutcome::Refused { reason } if reason.contains("not in the current scan"))
        );
    }

    #[test]
    fn delete_and_archive_report_each_finished_session() {
        let (_root, catalog) = catalog_with_old_pi_session();
        let scans = catalog.scan();
        let uids = vec![uid(&scans[0].sessions[0]), "missing".to_string()];
        let expected = vec![
            TaskProgress { done: 0, total: 2 },
            TaskProgress { done: 1, total: 2 },
            TaskProgress { done: 2, total: 2 },
        ];

        let reports = Mutex::new(Vec::new());
        catalog.toggle_archive_with_progress(&uids, &NoopTrash, SystemTime::now(), &|p| {
            reports.lock().unwrap().push(p)
        });
        assert_eq!(*reports.lock().unwrap(), expected);

        reports.lock().unwrap().clear();
        catalog.delete_with_progress(&uids, &NoopTrash, SystemTime::now(), &|p| {
            reports.lock().unwrap().push(p)
        });
        assert_eq!(*reports.lock().unwrap(), expected);
    }

    /// Records what it was asked to trash, and actually removes it so later checks see that.
    #[derive(Default)]
    struct RecordingTrash(Mutex<Vec<std::path::PathBuf>>);
    impl DeleteBackend for RecordingTrash {
        fn trash(&self, paths: &[std::path::PathBuf]) -> Result<(), String> {
            for path in paths {
                if path.is_dir() {
                    fs::remove_dir_all(path).unwrap();
                } else {
                    fs::remove_file(path).unwrap();
                }
            }
            self.0.lock().unwrap().extend(paths.iter().cloned());
            Ok(())
        }
        fn run(&self, _command: &crate::adapter::AgentCommand) -> Result<(), String> {
            Ok(())
        }
    }

    /// One Claude Code project with a single, old session and a memory folder.
    fn catalog_with_claude_memory() -> (tempfile::TempDir, Catalog, std::path::PathBuf) {
        let config = tempfile::tempdir().unwrap();
        let project = config.path().join("projects").join("-work-app");
        let memory_dir = project.join("memory");
        fs::create_dir_all(&memory_dir).unwrap();
        fs::write(memory_dir.join("MEMORY.md"), "- [Git](git.md)").unwrap();
        fs::write(memory_dir.join("git.md"), "---\nname: git\n---\n").unwrap();
        let transcript = project.join("a9d8b9f2-3d8c-48bd-8b2d-ed6447b3e25f.jsonl");
        fs::write(
            &transcript,
            r#"{"type":"user","cwd":"/work/app","message":{"role":"user","content":"hi"}}"#,
        )
        .unwrap();
        let old = fs::FileTimes::new().set_modified(SystemTime::now() - Duration::from_secs(3600));
        fs::set_times(&transcript, old).unwrap();
        let catalog = Catalog::new(
            vec![Box::new(crate::agents::claude::ClaudeAdapter::new(
                config.path().to_path_buf(),
            ))],
            Duration::from_secs(60),
        );
        (config, catalog, memory_dir)
    }

    #[test]
    fn offers_memory_with_the_last_session_and_trashes_it_once_unused() {
        let (_config, catalog, memory_dir) = catalog_with_claude_memory();
        let scans = catalog.scan();
        let id = uid(&scans[0].sessions[0]);
        let trash = RecordingTrash::default();

        let offered = catalog.memory_left_behind(std::slice::from_ref(&id));
        assert_eq!(offered.len(), 1);
        assert_eq!(offered[0].folder, memory_dir);
        let refused = catalog.trash_memory(&memory_dir, true, &trash).unwrap_err();
        assert!(refused.contains("still used"), "{refused}");

        catalog.delete(&[id], &trash, SystemTime::now());
        catalog.trash_memory(&memory_dir, true, &trash).unwrap();

        assert!(!memory_dir.exists());
    }

    #[test]
    fn reads_and_trashes_only_agent_memory() {
        let (config, catalog, memory_dir) = catalog_with_claude_memory();
        catalog.scan();
        let trash = RecordingTrash::default();

        assert_eq!(catalog.memory().len(), 1);
        assert!(
            catalog
                .read_memory_file(&memory_dir.join("git.md"))
                .unwrap()
                .contains("name: git")
        );
        let transcript = memory_dir
            .parent()
            .unwrap()
            .join("a9d8b9f2-3d8c-48bd-8b2d-ed6447b3e25f.jsonl");
        assert!(catalog.read_memory_file(&transcript).is_err());
        assert!(catalog.trash_memory(config.path(), false, &trash).is_err());
        assert!(trash.0.lock().unwrap().is_empty());

        catalog.trash_memory(&memory_dir, false, &trash).unwrap();
        assert_eq!(*trash.0.lock().unwrap(), vec![memory_dir]);
    }

    #[test]
    fn unknown_uid_is_refused_in_preview() {
        let (_root, catalog) = catalog_with_old_pi_session();
        catalog.scan();
        let preview = catalog.preview(&["pi:/etc/passwd".into()], SystemTime::now());
        assert!(preview[0].session.is_none());
        assert!(preview[0].result.is_err());
    }

    #[test]
    fn owns_only_scanned_session_files() {
        let (root, catalog) = catalog_with_old_pi_session();
        let scans = catalog.scan();
        let file = scans[0].sessions[0].primary_file.clone();
        assert!(catalog.owns_path(&file));
        assert!(!catalog.owns_path(root.path()));
        assert!(!catalog.owns_path(std::path::Path::new("/etc/passwd")));
    }

    #[test]
    fn project_dir_resolves_only_existing_folders_of_scanned_sessions() {
        let root = tempfile::tempdir().unwrap();
        let project = tempfile::tempdir().unwrap();
        let dir = root.path().join("--p--");
        fs::create_dir(&dir).unwrap();
        for (name, cwd) in [
            ("t_a.jsonl", project.path().to_str().unwrap()),
            ("t_b.jsonl", "/does/not/exist"),
        ] {
            let header = serde_json::json!({ "type": "session", "id": name, "cwd": cwd });
            fs::write(dir.join(name), header.to_string()).unwrap();
        }
        let catalog = Catalog::new(
            vec![Box::new(PiAdapter::new(root.path().to_path_buf()))],
            Duration::from_secs(60),
        );
        let scans = catalog.scan();
        let uid_of = |name: &str| uid(scans[0].sessions.iter().find(|s| s.id == name).unwrap());

        assert_eq!(
            catalog.project_dir(&uid_of("t_a.jsonl")).unwrap(),
            project.path()
        );
        assert!(
            catalog
                .project_dir(&uid_of("t_b.jsonl"))
                .unwrap_err()
                .contains("no longer exists")
        );
        assert!(
            catalog
                .project_dir("pi:/nope")
                .unwrap_err()
                .contains("not in the current scan")
        );
    }

    #[test]
    fn claude_subagent_reopens_its_own_parent_and_refuses_missing_files() {
        use crate::agents::claude::ClaudeAdapter;

        let config = tempfile::tempdir().unwrap();
        let id = "01a1b209-2d68-7e51-bd0c-2954bbab717e";
        let project = config.path().join("original project");
        fs::create_dir(&project).unwrap();
        let file = config.path().join(format!("projects/current/{id}.jsonl"));
        let subagent = config
            .path()
            .join(format!("projects/current/{id}/subagents/agent-child.jsonl"));
        fs::create_dir_all(subagent.parent().unwrap()).unwrap();
        let message =
            serde_json::json!({ "type": "user", "cwd": project, "message": { "content": "Hi" } });
        fs::write(&file, message.to_string()).unwrap();
        fs::write(&subagent, message.to_string()).unwrap();

        let duplicate = config.path().join(format!("projects/copy/{id}.jsonl"));
        fs::create_dir(duplicate.parent().unwrap()).unwrap();
        fs::write(&duplicate, message.to_string()).unwrap();
        let cli = config.path().join("claude.exe");
        #[cfg(unix)]
        crate::agents::write_test_executable(&cli, "#!/bin/sh\n");
        #[cfg(windows)]
        fs::write(&cli, "").unwrap();
        let adapter = ClaudeAdapter::new(config.path().to_path_buf()).with_cli(Some(cli.clone()));
        let catalog = Catalog::new(vec![Box::new(adapter)], Duration::from_secs(60));
        let scans = catalog.scan();
        let child = scans[0]
            .sessions
            .iter()
            .find(|session| session.part_of_parent)
            .unwrap();
        let uid = uid(child);

        assert!(catalog.can_resume(child, ResumeMode::Terminal));
        let ResumeLaunch::Cli {
            program, args, cwd, ..
        } = catalog.resume(&uid, ResumeMode::Terminal).unwrap()
        else {
            panic!("expected a Claude Code invocation");
        };
        assert_eq!(program, cli);
        assert_eq!(args, ["--resume", id]);
        assert_eq!(cwd, project);
        #[cfg(any(target_os = "macos", windows))]
        {
            let ResumeLaunch::Cli { args, .. } = catalog.resume(&uid, ResumeMode::Desktop).unwrap()
            else {
                panic!("expected Claude Desktop CLI handoff");
            };
            assert_eq!(args, ["--desktop", "--resume", id]);
        }
        fs::remove_dir(&project).unwrap();
        assert!(
            catalog
                .resume(&uid, ResumeMode::Terminal)
                .unwrap_err()
                .contains("no longer exists")
        );
        fs::remove_file(&file).unwrap();
        assert!(
            catalog
                .resume(&uid, ResumeMode::Terminal)
                .unwrap_err()
                .contains("The session is missing")
        );
        assert!(duplicate.exists());
    }

    #[test]
    fn codex_delete_preview_counts_spawned_descendants_but_not_guardians() {
        use crate::agents::codex::CodexAdapter;
        let home = tempfile::tempdir().unwrap();
        let day = home.path().join("sessions/2026/11/06");
        fs::create_dir_all(&day).unwrap();
        let uuid = |n: u8| format!("01a1b21a-26bc-7700-ae31-919e0387ce{n:02}");
        let write = |n: u8, extra: &str| {
            let path = day.join(format!("rollout-x-{}.jsonl", uuid(n)));
            fs::write(
                &path,
                format!(
                    r#"{{"type":"session_meta","payload":{{"id":"{}"{extra}}}}}"#,
                    uuid(n)
                ),
            )
            .unwrap();
            let old =
                fs::FileTimes::new().set_modified(SystemTime::now() - Duration::from_secs(3600));
            fs::set_times(&path, old).unwrap();
        };
        let spawn = |parent: u8| {
            format!(
                r#","source":{{"subagent":{{"thread_spawn":{{"parent_thread_id":"{}"}}}}}}"#,
                uuid(parent)
            )
        };
        write(1, "");
        write(2, &spawn(1));
        write(3, &spawn(2));
        write(
            4,
            &format!(
                r#","parent_thread_id":"{}","thread_source":"guardian_review""#,
                uuid(1)
            ),
        );
        let catalog = Catalog::new(
            vec![Box::new(CodexAdapter::new(
                home.path().to_path_buf(),
                Some("/bin/codex".into()),
            ))],
            Duration::from_secs(60),
        );
        let scans = catalog.scan();
        let parent = scans[0].sessions.iter().find(|s| s.id == uuid(1)).unwrap();

        let preview = catalog.preview(&[uid(parent)], SystemTime::now());

        let plan = preview[0].result.as_ref().unwrap();
        assert_eq!(
            plan.warning.as_deref(),
            Some("Codex also deletes 2 subagent sessions that this session started.")
        );
    }

    #[test]
    fn selected_children_deleted_with_a_selected_parent_are_not_deleted_separately() {
        use crate::agents::codex::CodexAdapter;
        let home = tempfile::tempdir().unwrap();
        let day = home.path().join("sessions/2026/11/06");
        fs::create_dir_all(&day).unwrap();
        let uuid = |n: u8| format!("01a1b21a-26bc-7700-ae31-919e0387ce{n:02}");
        let write = |n: u8, extra: String| {
            let path = day.join(format!("rollout-x-{}.jsonl", uuid(n)));
            fs::write(
                &path,
                format!(
                    r#"{{"type":"session_meta","payload":{{"id":"{}"{extra}}}}}"#,
                    uuid(n)
                ),
            )
            .unwrap();
            let old =
                fs::FileTimes::new().set_modified(SystemTime::now() - Duration::from_secs(3600));
            fs::set_times(&path, old).unwrap();
        };
        let spawn = |parent: u8| {
            format!(
                r#","source":{{"subagent":{{"thread_spawn":{{"parent_thread_id":"{}"}}}}}}"#,
                uuid(parent)
            )
        };
        write(1, String::new());
        write(2, spawn(1));
        write(3, spawn(2));
        write(4, format!(r#","parent_thread_id":"{}""#, uuid(1)));
        let catalog = Catalog::new(
            vec![Box::new(CodexAdapter::new(
                home.path().to_path_buf(),
                Some("/bin/codex".into()),
            ))],
            Duration::from_secs(60),
        );
        let scans = catalog.scan();
        let uid_of = |n: u8| uid(scans[0].sessions.iter().find(|s| s.id == uuid(n)).unwrap());

        let preview = catalog.preview(&[uid_of(1), uid_of(3), uid_of(4)], SystemTime::now());

        assert!(preview[0].result.is_ok());
        assert!(
            preview[1]
                .result
                .as_ref()
                .unwrap_err()
                .contains("Deleted along with its parent")
        );
        assert!(
            preview[2].result.is_ok(),
            "guardian reviews aren't deleted with their parent"
        );
    }

    #[test]
    fn progress_only_moves_forward_and_ends_at_the_total() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("--p--");
        fs::create_dir(&dir).unwrap();
        for index in 0..5 {
            fs::write(
                dir.join(format!("t_{index}.jsonl")),
                "x".repeat(1000 * (index + 1)),
            )
            .unwrap();
        }
        let catalog = Catalog::new(
            vec![Box::new(PiAdapter::new(root.path().to_path_buf()))],
            Duration::from_secs(60),
        );
        let reports = Mutex::new(Vec::new());

        catalog.scan_with_progress(&|status| reports.lock().unwrap().push(status));

        let reports = reports.into_inner().unwrap();
        assert!(reports.windows(2).all(|pair| pair[0].done <= pair[1].done));
        assert!(
            reports
                .iter()
                .all(|status| status.total == 15_000 && status.done <= status.total)
        );
        assert_eq!(reports.last().unwrap().done, 15_000);
        assert_eq!(reports[0].agent, "Pi");
    }

    #[test]
    fn claude_subagents_are_view_only_children_counted_in_the_parents_delete() {
        use crate::agents::claude::ClaudeAdapter;
        let config = tempfile::tempdir().unwrap();
        let id = "a9d8b9f2-3d8c-48bd-8b2d-ed6447b3e25f";
        let project = config.path().join("projects").join("-w");
        let subagents = project.join(id).join("subagents");
        fs::create_dir_all(&subagents).unwrap();
        let memory = project.join("memory");
        fs::create_dir(&memory).unwrap();
        let memory_file = memory.join("MEMORY.md");
        fs::write(&memory_file, "Keep this memory").unwrap();
        let old = fs::FileTimes::new().set_modified(SystemTime::now() - Duration::from_secs(3600));
        let parent = project.join(format!("{id}.jsonl"));
        fs::write(
            &parent,
            [
                r#"{"type":"user","cwd":"/w","message":{"role":"user","content":"main task"}}"#,
                r#"{"type":"assistant","effort":"high","message":{"role":"assistant","model":"claude-opus-5","content":[]}}"#,
                r#"{"type":"assistant","isSidechain":true,"effort":"low","message":{"role":"assistant","model":"claude-opus-5","content":[]}}"#,
                r#"{"type":"assistant","message":{"role":"assistant","model":"<synthetic>","content":[]}}"#,
            ]
            .join("\n"),
        )
        .unwrap();
        let child = subagents.join("agent-a1.jsonl");
        fs::write(
            &child,
            [
                r#"{"type":"user","isSidechain":true,"message":{"role":"user","content":"look things up"}}"#,
                r#"{"type":"assistant","isSidechain":true,"effort":"low","message":{"role":"assistant","model":"claude-opus-5","content":[]}}"#,
            ]
            .join("\n"),
        )
        .unwrap();
        fs::write(
            subagents.join("agent-a1.meta.json"),
            r#"{"description":"Research the API","agentType":"general-purpose"}"#,
        )
        .unwrap();
        for file in [&parent, &child] {
            fs::set_times(file, old).unwrap();
        }
        let catalog = Catalog::new(
            vec![Box::new(ClaudeAdapter::new(config.path().to_path_buf()))],
            Duration::from_secs(60),
        );
        let scans = catalog.scan();
        let sessions = &scans[0].sessions;
        let sub = sessions.iter().find(|s| s.part_of_parent).unwrap();
        let main = sessions.iter().find(|s| !s.part_of_parent).unwrap();

        assert_eq!(sub.title.as_deref(), Some("Research the API"));
        assert_eq!(sub.agent_type.as_deref(), Some("general-purpose"));
        assert_eq!(sub.parent_id.as_deref(), Some(id));
        assert_eq!(sub.reasoning_effort.as_deref(), Some("low"));
        assert_eq!(main.reasoning_effort.as_deref(), Some("high"));
        assert_eq!(sub.files.len(), 2);
        assert!(matches!(
            catalog.delete_plan(sub),
            Some(DeletePlan::ReadOnly { .. })
        ));
        assert_eq!(
            catalog.transcript(&uid(sub)).unwrap().head[0].text,
            "look things up"
        );

        let preview = catalog.preview(&[uid(main)], SystemTime::now());
        assert_eq!(
            preview[0].result.as_ref().unwrap().warning.as_deref(),
            Some("This also removes its 1 subagent session.")
        );

        let uids = [uid(main)];
        fs::write(&child, "updated subagent transcript").unwrap();
        let (outcome, _) = catalog.delete_with_confirmed_files_and_workspaces(
            &uids,
            &uids,
            &[],
            &NoopTrash,
            SystemTime::now(),
            &|_| {},
        );
        assert!(matches!(
            &outcome[0].1,
            DeleteOutcome::Refused { reason } if reason.contains("changed")
        ));
        assert!(parent.exists());
        assert_eq!(
            fs::read_to_string(&child).unwrap(),
            "updated subagent transcript"
        );

        assert!(catalog.preview(&uids, SystemTime::now())[0].result.is_ok());
        let (outcome, _) = catalog.delete_with_confirmed_files_and_workspaces(
            &uids,
            &uids,
            &[],
            &NoopTrash,
            SystemTime::now(),
            &|_| {},
        );
        assert!(matches!(
            outcome[0].1,
            DeleteOutcome::DeletedPermanently { .. }
        ));
        assert!(!parent.exists());
        assert!(!subagents.exists());
        assert_eq!(fs::read_to_string(memory_file).unwrap(), "Keep this memory");
        assert!(catalog.key_of(&uid(sub)).is_none());
        assert!(catalog.scan()[0].sessions.is_empty());
    }

    #[test]
    fn pi_sessions_cannot_be_archived() {
        let (_root, catalog) = catalog_with_old_pi_session();
        let scans = catalog.scan();
        let session = &scans[0].sessions[0];
        assert!(!catalog.can_archive(session));
        let outcome = catalog.toggle_archive(&[uid(session)], &NoopTrash, SystemTime::now());
        assert!(
            matches!(&outcome[0].1, ArchiveOutcome::Refused { reason } if reason.contains("can't archive"))
        );
    }

    #[test]
    fn preview_lists_files_for_known_uid() {
        let (_root, catalog) = catalog_with_old_pi_session();
        let scans = catalog.scan();
        let session = &scans[0].sessions[0];
        let preview = catalog.preview(&[uid(session)], SystemTime::now());
        assert_eq!(&preview[0].result.as_ref().unwrap().files, &session.files);
    }

    #[test]
    fn permanent_delete_requires_a_preview_and_refuses_changed_sessions() {
        let (_root, catalog) = catalog_with_old_pi_session();
        let scans = catalog.scan();
        let session = &scans[0].sessions[0];
        let uids = [uid(session)];
        let now = SystemTime::now();
        let delete =
            || catalog.delete_confirmed_with_progress(&uids, &uids, &NoopTrash, now, &|_| {});

        assert!(matches!(
            &delete()[0].1,
            DeleteOutcome::Refused { reason } if reason.contains("Preview")
        ));
        assert!(session.primary_file.exists());

        assert!(catalog.preview(&uids, now)[0].result.is_ok());
        fs::write(&session.primary_file, "changed").unwrap();
        assert!(matches!(
            &delete()[0].1,
            DeleteOutcome::Refused { reason } if reason.contains("changed")
        ));
        assert!(session.primary_file.exists());
    }

    #[test]
    fn purge_project_goes_to_the_named_agent() {
        let (_root, catalog) = catalog_with_old_pi_session();
        let folder = std::path::Path::new("/nowhere");

        assert!(
            catalog
                .purge_project("pi", folder, &NoopTrash)
                .unwrap_err()
                .contains("Pi can't purge")
        );
        assert!(
            catalog
                .purge_project("nope", folder, &NoopTrash)
                .unwrap_err()
                .contains("Unknown agent")
        );
    }
}
