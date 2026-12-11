use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use chrono::{DateTime, Utc};

use crate::agents;
use crate::delete::{DeleteBackend, FilesystemDelete};
use crate::fs_util;

pub const ANTIGRAVITY_IDE_ID: &str = "antigravity-ide";
pub const GEMINI_CLI_ID: &str = "gemini-cli";
pub const JETBRAINS_AI_ASSISTANT_ID: &str = "jetbrains-ai-assistant";

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LegacyFolder {
    pub id: String,
    pub agent: &'static str,
    pub agent_name: &'static str,
    pub folder: PathBuf,
    pub size_bytes: u64,
    pub file_count: usize,
    pub last_modified: Option<DateTime<Utc>>,
    pub running: bool,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum LegacyDeleteOutcome {
    Trashed { folder: PathBuf },
    DeletedPermanently { folder: PathBuf },
    Refused { reason: String },
    Failed { error: String },
}

#[derive(Clone, Debug)]
pub struct LegacyScanner {
    antigravity_ide_dir: PathBuf,
    gemini_cli_dir: PathBuf,
    jetbrains_config_dir: PathBuf,
}

struct Candidate {
    id: String,
    agent: &'static str,
    agent_name: &'static str,
    folder: PathBuf,
    root: PathBuf,
}

impl LegacyScanner {
    pub fn new(
        antigravity_ide_dir: PathBuf,
        gemini_cli_dir: PathBuf,
        jetbrains_config_dir: PathBuf,
    ) -> Self {
        Self {
            antigravity_ide_dir,
            gemini_cli_dir,
            jetbrains_config_dir,
        }
    }

    pub fn from_env() -> Self {
        let home = agents::home_dir();
        let antigravity_ide_dir = agents::env_dir("MARDUK_ANTIGRAVITY_IDE_DIR")
            .unwrap_or_else(|| home.join(".gemini").join("antigravity-ide"));
        let gemini_cli_dir =
            agents::env_dir("GEMINI_CLI_HOME").unwrap_or_else(|| home.join(".gemini"));
        let jetbrains_config_dir = agents::env_dir("MARDUK_JETBRAINS_CONFIG_DIR")
            .unwrap_or_else(|| agents::jetbrains::config_dir(&home));
        Self::new(antigravity_ide_dir, gemini_cli_dir, jetbrains_config_dir)
    }

    fn candidates(&self) -> Vec<Candidate> {
        let mut found = Vec::new();

        if let Some(parent) = self.antigravity_ide_dir.parent() {
            Self::push_if_present(
                &mut found,
                Candidate {
                    id: ANTIGRAVITY_IDE_ID.into(),
                    agent: ANTIGRAVITY_IDE_ID,
                    agent_name: "Antigravity 1",
                    folder: self.antigravity_ide_dir.clone(),
                    root: parent.to_path_buf(),
                },
            );
        }

        Self::push_if_present(
            &mut found,
            Candidate {
                id: GEMINI_CLI_ID.into(),
                agent: GEMINI_CLI_ID,
                agent_name: "Gemini CLI",
                folder: self.gemini_cli_dir.join("tmp"),
                root: self.gemini_cli_dir.clone(),
            },
        );

        let mut ide_dirs: Vec<PathBuf> = fs::read_dir(&self.jetbrains_config_dir)
            .ok()
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|entry| {
                let kind = entry.file_type().ok()?;
                kind.is_dir().then(|| entry.path())
            })
            .collect();
        ide_dirs.sort();
        for ide_dir in ide_dirs {
            let Some(name) = ide_dir.file_name().and_then(|name| name.to_str()) else {
                continue;
            };
            Self::push_if_present(
                &mut found,
                Candidate {
                    id: format!("{JETBRAINS_AI_ASSISTANT_ID}:{name}"),
                    agent: JETBRAINS_AI_ASSISTANT_ID,
                    agent_name: "JetBrains AI Assistant",
                    folder: ide_dir.join("aia-task-history"),
                    root: self.jetbrains_config_dir.clone(),
                },
            );
        }

        found
    }

    fn push_if_present(out: &mut Vec<Candidate>, candidate: Candidate) {
        if is_real_dir(&candidate.folder)
            && fs_util::is_strictly_within(&candidate.folder, std::slice::from_ref(&candidate.root))
        {
            out.push(candidate);
        }
    }

    pub fn count(&self) -> usize {
        self.candidates().len()
    }
}

fn is_real_dir(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|meta| meta.file_type().is_dir())
}

fn is_recent(modified: Option<SystemTime>, now: SystemTime, window: Duration) -> bool {
    let Some(time) = modified else {
        return false;
    };
    match now.duration_since(time) {
        Ok(age) => age < window,
        Err(_) => true,
    }
}

struct PreviewedLegacy {
    folder: PathBuf,
    root: PathBuf,
    snapshot: FilesystemDelete,
}

#[derive(Default)]
pub(crate) struct LegacyState {
    previews: HashMap<String, PreviewedLegacy>,
}

impl LegacyState {
    pub(crate) fn owns_path(&self, path: &Path) -> bool {
        self.previews.values().any(|entry| entry.folder == path)
    }

    pub(crate) fn preview(
        &mut self,
        scanner: &LegacyScanner,
        now: SystemTime,
        running_window: Duration,
    ) -> Vec<LegacyFolder> {
        self.previews.clear();
        let mut folders = Vec::new();
        for candidate in scanner.candidates() {
            let Ok(snapshot) = FilesystemDelete::capture(std::slice::from_ref(&candidate.folder))
            else {
                continue;
            };
            let (size_bytes, file_count, newest) = snapshot.stats();
            let running = is_recent(newest, now, running_window);
            let folder = LegacyFolder {
                id: candidate.id.clone(),
                agent: candidate.agent,
                agent_name: candidate.agent_name,
                folder: candidate.folder.clone(),
                size_bytes,
                file_count,
                last_modified: newest.map(DateTime::<Utc>::from),
                running,
            };
            self.previews.insert(
                candidate.id,
                PreviewedLegacy {
                    folder: candidate.folder,
                    root: candidate.root,
                    snapshot,
                },
            );
            folders.push(folder);
        }
        folders
    }

    pub(crate) fn delete(
        &mut self,
        ids: &[String],
        permanent: bool,
        backend: &dyn DeleteBackend,
        now: SystemTime,
        running_window: Duration,
    ) -> Vec<(String, LegacyDeleteOutcome)> {
        ids.iter()
            .map(|id| {
                let outcome = self.delete_one(id, permanent, backend, now, running_window);
                (id.clone(), outcome)
            })
            .collect()
    }

    fn delete_one(
        &mut self,
        id: &str,
        permanent: bool,
        backend: &dyn DeleteBackend,
        now: SystemTime,
        running_window: Duration,
    ) -> LegacyDeleteOutcome {
        let Some(entry) = self.previews.get(id) else {
            return LegacyDeleteOutcome::Refused {
                reason: "Legacy data was not previewed. Reopen the dialog and try again.".into(),
            };
        };
        if !is_real_dir(&entry.folder)
            || !fs_util::is_strictly_within(&entry.folder, std::slice::from_ref(&entry.root))
        {
            return LegacyDeleteOutcome::Refused {
                reason: "The folder no longer exists or is outside its expected directory.".into(),
            };
        }
        let Ok(current) = FilesystemDelete::capture(std::slice::from_ref(&entry.folder)) else {
            return LegacyDeleteOutcome::Refused {
                reason: "The folder could not be verified. Reopen the dialog and try again.".into(),
            };
        };
        if current != entry.snapshot {
            return LegacyDeleteOutcome::Refused {
                reason:
                    "The folder changed after it was previewed. Reopen the dialog and try again."
                        .into(),
            };
        }
        let (_, _, newest) = current.stats();
        if is_recent(newest, now, running_window) {
            return LegacyDeleteOutcome::Refused {
                reason: "This folder was modified recently and may still be in use.".into(),
            };
        }
        let folder = entry.folder.clone();
        let outcome = if permanent {
            match entry
                .snapshot
                .remove(&entry.folder, std::slice::from_ref(&entry.root))
            {
                Ok(()) => LegacyDeleteOutcome::DeletedPermanently { folder },
                Err(error) => LegacyDeleteOutcome::Failed { error },
            }
        } else {
            match backend.trash(std::slice::from_ref(&entry.folder)) {
                Ok(()) => LegacyDeleteOutcome::Trashed { folder },
                Err(error) => LegacyDeleteOutcome::Failed { error },
            }
        };
        if matches!(
            outcome,
            LegacyDeleteOutcome::Trashed { .. } | LegacyDeleteOutcome::DeletedPermanently { .. }
        ) {
            self.previews.remove(id);
        }
        outcome
    }
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;

    use super::*;
    use crate::adapter::AgentCommand;

    struct FakeBackend {
        trashed: RefCell<Vec<PathBuf>>,
        fail_trash: Option<String>,
    }

    impl FakeBackend {
        fn ok() -> Self {
            Self {
                trashed: RefCell::new(Vec::new()),
                fail_trash: None,
            }
        }

        fn failing(message: &str) -> Self {
            Self {
                trashed: RefCell::new(Vec::new()),
                fail_trash: Some(message.into()),
            }
        }
    }

    impl DeleteBackend for FakeBackend {
        fn trash(&self, paths: &[PathBuf]) -> Result<(), String> {
            if let Some(error) = &self.fail_trash {
                return Err(error.clone());
            }
            for path in paths {
                self.trashed.borrow_mut().push(path.clone());
                fs::remove_dir_all(path).map_err(|error| error.to_string())?;
            }
            Ok(())
        }

        fn run(&self, _command: &AgentCommand) -> Result<(), String> {
            unreachable!()
        }
    }

    fn set_old(path: &Path, now: SystemTime) {
        let old = filetime::FileTime::from_system_time(now - Duration::from_secs(3600));
        filetime::set_file_mtime(path, old).unwrap();
    }

    fn fixture() -> (tempfile::TempDir, LegacyScanner, SystemTime) {
        let dir = tempfile::tempdir().unwrap();
        let now = SystemTime::now();
        let gemini = dir.path().join(".gemini");
        let agy_ide = gemini.join("antigravity-ide");
        let agy_file = agy_ide.join("conversations").join("old.pb");
        fs::create_dir_all(agy_file.parent().unwrap()).unwrap();
        fs::write(&agy_file, b"encrypted").unwrap();
        set_old(&agy_file, now);
        set_old(agy_file.parent().unwrap(), now);
        set_old(&agy_ide, now);

        let gemini_tmp = gemini.join("tmp");
        let gemini_chat = gemini_tmp.join("project").join("chats").join("s1.jsonl");
        fs::create_dir_all(gemini_chat.parent().unwrap()).unwrap();
        fs::write(&gemini_chat, b"{\"$set\":{}}\n").unwrap();
        set_old(&gemini_chat, now);
        set_old(gemini_chat.parent().unwrap(), now);
        set_old(&gemini_tmp.join("project"), now);
        set_old(&gemini_tmp, now);

        let jb = dir.path().join("JetBrains");
        let aia = jb.join("IntelliJIdea2026.3").join("aia-task-history");
        let events = aia.join("chat.events");
        fs::create_dir_all(&aia).unwrap();
        fs::write(&events, b"events").unwrap();
        set_old(&events, now);
        set_old(&aia, now);

        let scanner = LegacyScanner::new(agy_ide, gemini, jb);
        (dir, scanner, now)
    }

    #[test]
    fn finds_all_three_legacy_targets() {
        let (_dir, scanner, now) = fixture();
        let mut state = LegacyState::default();
        assert_eq!(scanner.count(), 3);

        let found = state.preview(&scanner, now, Duration::from_secs(300));
        let ids: Vec<&str> = found.iter().map(|item| item.id.as_str()).collect();
        assert_eq!(
            ids,
            vec![
                "antigravity-ide",
                "gemini-cli",
                "jetbrains-ai-assistant:IntelliJIdea2026.3",
            ]
        );
        assert!(
            found
                .iter()
                .all(|item| item.file_count == 1 && !item.running)
        );
    }

    #[test]
    fn trashes_and_permanently_deletes_verified_folders() {
        let (_dir, scanner, now) = fixture();
        let mut state = LegacyState::default();
        let found = state.preview(&scanner, now, Duration::from_secs(300));
        let backend = FakeBackend::ok();

        let trashed = state.delete(
            &[found[0].id.clone()],
            false,
            &backend,
            now,
            Duration::from_secs(300),
        );
        assert!(matches!(
            trashed.as_slice(),
            [(id, LegacyDeleteOutcome::Trashed { .. })] if id == "antigravity-ide"
        ));
        assert!(!found[0].folder.exists());

        let permanent = state.delete(
            &[found[1].id.clone()],
            true,
            &backend,
            now,
            Duration::from_secs(300),
        );
        assert!(matches!(
            permanent.as_slice(),
            [(id, LegacyDeleteOutcome::DeletedPermanently { .. })] if id == "gemini-cli"
        ));
        assert!(!found[1].folder.exists());
        assert!(found[2].folder.exists());
    }

    #[test]
    fn refuses_recently_modified_and_changed_folders() {
        let (_dir, scanner, now) = fixture();
        let mut state = LegacyState::default();
        let found = state.preview(&scanner, now, Duration::from_secs(300));
        let backend = FakeBackend::ok();

        fs::write(found[0].folder.join("new.pb"), b"fresh").unwrap();
        let changed = state.delete(
            &[found[0].id.clone()],
            true,
            &backend,
            now,
            Duration::from_secs(300),
        );
        assert!(matches!(
            changed.as_slice(),
            [(_, LegacyDeleteOutcome::Refused { .. })]
        ));
        assert!(found[0].folder.exists());

        let refreshed = state.preview(&scanner, now, Duration::from_secs(300));
        assert!(refreshed[0].running);
        let active = state.delete(
            &[refreshed[0].id.clone()],
            false,
            &backend,
            now,
            Duration::from_secs(300),
        );
        assert!(matches!(
            active.as_slice(),
            [(_, LegacyDeleteOutcome::Refused { .. })]
        ));
    }

    #[test]
    fn reports_trash_failure() {
        let (_dir, scanner, now) = fixture();
        let mut state = LegacyState::default();
        state.preview(&scanner, now, Duration::from_secs(300));
        let backend = FakeBackend::failing("disk full");

        let outcomes = state.delete(
            &["antigravity-ide".into()],
            false,
            &backend,
            now,
            Duration::from_secs(300),
        );
        assert!(matches!(
            outcomes.as_slice(),
            [(_, LegacyDeleteOutcome::Failed { error })] if error == "disk full"
        ));
    }
}
