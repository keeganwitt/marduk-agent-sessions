use std::path::{Path, PathBuf};

use crate::session::Session;
use crate::transcript::Transcript;

pub trait AgentAdapter: Send + Sync {
    fn id(&self) -> &'static str;
    fn display_name(&self) -> &'static str;
    /// Directories this agent's sessions live under. Deletes are confined to these.
    fn roots(&self) -> Vec<PathBuf>;
    /// Scans, reporting the bytes of each transcript as it's read.
    fn scan_with(&self, progress: &dyn ScanProgress) -> ScanResult;
    fn scan(&self) -> ScanResult {
        self.scan_with(&NoProgress)
    }
    /// Bytes `scan_with` will report in total, found cheaply (listing files, not reading
    /// them), so progress can be shown against a known total.
    fn estimate_scan_bytes(&self) -> u64 {
        0
    }
    fn delete_plan(&self, session: &Session) -> DeletePlan;
    fn chat_workspaces(&self) -> Result<Vec<ChatWorkspace>, String> {
        Ok(Vec::new())
    }
    fn unused_chat_workspaces(
        &self,
        _workspaces: &[ChatWorkspace],
    ) -> Result<std::collections::HashSet<String>, String> {
        Ok(Default::default())
    }
    fn is_same_chat_workspace(&self, _workspace: &ChatWorkspace) -> bool {
        false
    }
    /// How this agent's sessions are deleted and archived, in words for the help dialog.
    /// Keep it in step with `delete_plan` and `archive_command`.
    fn mechanics(&self) -> Mechanics;
    fn transcript(&self, session: &Session) -> std::io::Result<Transcript>;
    /// What "unchanged since the scan" and "still running" are judged by. File-based agents
    /// use the transcript file; database-backed agents use the session's own row.
    fn fingerprint(&self, session: &Session) -> std::io::Result<crate::session::Fingerprint> {
        crate::fs_util::fingerprint(&session.primary_file)
    }
    /// Whether the session is still where the scan found it, used to confirm that an agent's
    /// delete or archive command really took effect.
    fn still_present(&self, session: &Session) -> bool {
        session.primary_file.exists()
    }
    /// The agent's CLI, for agents that need it to delete or archive.
    fn cli(&self) -> Option<&crate::agents::cli::Cli> {
        None
    }
    fn resume_target(
        &self,
        _session: &Session,
        _mode: crate::resume::ResumeMode,
    ) -> Option<crate::resume::ResumeTarget> {
        None
    }
    fn owns_resume_source(&self, session: &Session) -> bool {
        crate::fs_util::is_strictly_within(&session.primary_file, &self.roots())
    }
    /// Memory the agent keeps on disk; `sessions` are this agent's from the last scan.
    fn memory(&self, _sessions: &[Session]) -> Vec<crate::memory::MemoryStore> {
        Vec::new()
    }
    /// Whether `path` is one of this agent's memory files, which Marduk may read.
    fn owns_memory_file(&self, _path: &Path) -> bool {
        false
    }
    /// Whether `folder` is a memory folder Marduk may move to the Trash as a whole.
    fn owns_memory_folder(&self, _folder: &Path) -> bool {
        false
    }
    /// Whether the agent still has sessions that would use the memory in `folder`.
    fn memory_in_use(&self, _folder: &Path) -> bool {
        true
    }
    /// Memory that no session would use once `deleting` are gone from `all`.
    fn memory_left_behind(
        &self,
        _deleting: &[&Session],
        _all: &[Session],
    ) -> Vec<crate::memory::MemoryStore> {
        Vec::new()
    }
    /// Projects whose remaining sessions are all in `deleting`, which the agent's own command
    /// could purge once they're deleted. `all` are this agent's sessions from the last scan.
    fn purges_left_behind(&self, _deleting: &[&Session], _all: &[Session]) -> Vec<ProjectPurge> {
        Vec::new()
    }
    /// Purges `folder`'s project with the agent's own command, refusing while any session is
    /// left in it, and returns the command line that ran.
    fn purge_project(
        &self,
        folder: &Path,
        _backend: &dyn crate::delete::DeleteBackend,
    ) -> Result<String, String> {
        Err(format!(
            "{} can't purge {}.",
            self.display_name(),
            folder.display()
        ))
    }
    /// The agent's own command to archive this session, or to unarchive it when it is
    /// already archived. `None` when the agent has no native archive.
    fn archive_command(&self, _session: &Session) -> Option<AgentCommand> {
        None
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ChatWorkspace {
    pub(crate) thread_id: String,
    pub(crate) folder: PathBuf,
    pub(crate) resolved: PathBuf,
    pub(crate) created: std::time::SystemTime,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Mechanics {
    pub delete: String,
    pub archive: String,
}

/// What an agent keeps about a project besides its sessions (settings, prompt history,
/// memory), which its own command can remove once the project's last session is gone.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ProjectPurge {
    pub agent: &'static str,
    /// The agent's folder for the project, which the purge removes.
    pub folder: PathBuf,
    pub project_dir: String,
    pub command: AgentCommand,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AgentCommand {
    pub program: PathBuf,
    pub args: Vec<String>,
}

impl AgentCommand {
    pub fn command_line(&self) -> String {
        std::iter::once(self.program.display().to_string())
            .chain(self.args.iter().cloned())
            .collect::<Vec<_>>()
            .join(" ")
    }
}

pub trait ScanProgress: Sync {
    fn advance(&self, bytes: u64);
}

pub struct NoProgress;

impl ScanProgress for NoProgress {
    fn advance(&self, _bytes: u64) {}
}

#[derive(Debug, Default)]
pub struct ScanResult {
    pub sessions: Vec<Session>,
    /// False when part of the agent's storage could not be read, so absence from
    /// `sessions` must not be taken as proof that a session was deleted.
    pub complete: bool,
    pub errors: Vec<String>,
}

impl ScanResult {
    pub fn empty_complete() -> Self {
        Self {
            complete: true,
            ..Self::default()
        }
    }

    pub fn record_error(&mut self, error: String) {
        self.complete = false;
        self.errors.push(error);
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum DeletePlan {
    Trash {
        files: Vec<PathBuf>,
        /// Extra consequences the user should know about before confirming.
        warning: Option<String>,
    },
    /// Delete through the agent's own CLI, which also cleans up its indexes. Permanent.
    AgentCommand {
        command: AgentCommand,
        files: Vec<PathBuf>,
        /// Extra consequences the user should know about before confirming.
        warning: Option<String>,
    },
    ReadOnly {
        reason: String,
    },
}
