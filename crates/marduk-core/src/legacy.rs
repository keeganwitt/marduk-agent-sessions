use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use chrono::{DateTime, Utc};
use quick_xml::{Reader, events::Event};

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
    pub workspace_xml: bool,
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
    workspace_xml: bool,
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
                    workspace_xml: false,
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
                workspace_xml: false,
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
                    workspace_xml: false,
                },
            );
            let workspace = ide_dir.join("workspace");
            if !is_real_dir(&workspace)
                || !fs_util::is_strictly_within(
                    &workspace,
                    std::slice::from_ref(&self.jetbrains_config_dir),
                )
            {
                continue;
            }
            let Ok(entries) = fs::read_dir(&workspace) else {
                continue;
            };
            let mut paths: Vec<_> = entries.flatten().map(|entry| entry.path()).collect();
            paths.sort();
            for path in paths {
                let Some(file_name) = path.file_name().and_then(|name| name.to_str()) else {
                    continue;
                };
                if path.extension().and_then(|ext| ext.to_str()) != Some("xml")
                    || !is_real_file(&path)
                    || !fs_util::is_strictly_within(&path, std::slice::from_ref(&workspace))
                    || !fs::read_to_string(&path).is_ok_and(|xml| {
                        without_assistant_chats(&xml).is_ok_and(|updated| updated.is_some())
                    })
                {
                    continue;
                }
                found.push(Candidate {
                    id: format!("{JETBRAINS_AI_ASSISTANT_ID}:{name}:workspace:{file_name}"),
                    agent: JETBRAINS_AI_ASSISTANT_ID,
                    agent_name: "JetBrains AI Assistant",
                    folder: path,
                    root: workspace.clone(),
                    workspace_xml: true,
                });
            }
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

fn is_real_file(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|meta| meta.file_type().is_file())
}

fn without_assistant_chats(xml: &str) -> Result<Option<String>, quick_xml::Error> {
    let mut reader = Reader::from_str(xml);
    let mut depth = 0usize;
    let mut project = false;
    let mut root_seen = false;
    let mut output = String::new();
    let mut copied_through = 0;
    loop {
        let start = reader.buffer_position() as usize;
        let event = reader.read_event()?;
        match &event {
            Event::Start(element) | Event::Empty(element)
                if depth == 1 && project && element.name().as_ref() == "component" =>
            {
                let name = element.try_get_attribute("name")?;
                if name.is_some_and(|attribute| attribute.value.as_ref() == "ChatSessionStateTemp")
                {
                    if matches!(event, Event::Start(_)) {
                        reader.read_to_end(element.to_end().name())?;
                    }
                    output.push_str(&xml[copied_through..start]);
                    copied_through = reader.buffer_position() as usize;
                } else if matches!(event, Event::Start(_)) {
                    depth += 1;
                }
            }
            Event::Start(element) => {
                if depth == 0 {
                    if root_seen {
                        return Ok(None);
                    }
                    root_seen = true;
                    project = element.name().as_ref() == "project";
                }
                depth += 1;
            }
            Event::End(_) => depth = depth.saturating_sub(1),
            Event::Empty(_) if depth == 0 => {
                if root_seen {
                    return Ok(None);
                }
                root_seen = true;
            }
            Event::DocType(_) => return Ok(None),
            Event::Eof if depth != 0 => return Ok(None),
            Event::Eof => break,
            _ => {}
        }
    }
    if copied_through == 0 {
        return Ok(None);
    }
    output.push_str(&xml[copied_through..]);
    Ok(Some(output))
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
    workspace_xml: bool,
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
                workspace_xml: candidate.workspace_xml,
            };
            self.previews.insert(
                candidate.id,
                PreviewedLegacy {
                    folder: candidate.folder,
                    root: candidate.root,
                    snapshot,
                    workspace_xml: candidate.workspace_xml,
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
        let matches_type = if entry.workspace_xml {
            is_real_file(&entry.folder)
        } else {
            is_real_dir(&entry.folder)
        };
        if !matches_type
            || !fs_util::is_strictly_within(&entry.folder, std::slice::from_ref(&entry.root))
        {
            return LegacyDeleteOutcome::Refused {
                reason: "The item no longer exists or is outside its expected directory.".into(),
            };
        }
        let Ok(current) = FilesystemDelete::capture(std::slice::from_ref(&entry.folder)) else {
            return LegacyDeleteOutcome::Refused {
                reason: "The item could not be verified. Reopen the dialog and try again.".into(),
            };
        };
        if current != entry.snapshot {
            return LegacyDeleteOutcome::Refused {
                reason: "The item changed after it was previewed. Reopen the dialog and try again."
                    .into(),
            };
        }
        let (_, _, newest) = current.stats();
        if is_recent(newest, now, running_window) {
            return LegacyDeleteOutcome::Refused {
                reason: "This item was modified recently and may still be in use.".into(),
            };
        }
        let folder = entry.folder.clone();
        let outcome = if entry.workspace_xml {
            match entry.clean_workspace(permanent, backend) {
                Ok(()) if permanent => LegacyDeleteOutcome::DeletedPermanently { folder },
                Ok(()) => LegacyDeleteOutcome::Trashed { folder },
                Err(error) => LegacyDeleteOutcome::Failed { error },
            }
        } else if permanent {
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

impl PreviewedLegacy {
    fn clean_workspace(&self, permanent: bool, backend: &dyn DeleteBackend) -> Result<(), String> {
        let path = &self.folder;
        let original = fs::read_to_string(path).map_err(|error| error.to_string())?;
        let updated = without_assistant_chats(&original)
            .map_err(|error| error.to_string())?
            .ok_or("The workspace no longer has a readable AI Assistant chat component.")?;
        let parent = path.parent().ok_or("The workspace file has no parent.")?;
        let mut replacement =
            tempfile::NamedTempFile::new_in(parent).map_err(|error| error.to_string())?;
        replacement
            .write_all(updated.as_bytes())
            .and_then(|()| {
                replacement
                    .as_file()
                    .set_permissions(fs::metadata(path)?.permissions())
            })
            .and_then(|()| replacement.as_file().sync_all())
            .map_err(|error| error.to_string())?;
        if !permanent {
            let backup_dir = tempfile::Builder::new()
                .prefix("marduk-workspace-backup-")
                .tempdir_in(parent)
                .map_err(|error| error.to_string())?;
            let backup = backup_dir
                .path()
                .join(path.file_name().ok_or("Missing workspace filename.")?);
            fs::write(&backup, original.as_bytes()).map_err(|error| error.to_string())?;
            backend.trash(&[backup_dir.path().to_path_buf()])?;
        }
        if !is_real_file(path)
            || !fs_util::is_strictly_within(path, std::slice::from_ref(&self.root))
            || !FilesystemDelete::capture(std::slice::from_ref(path))
                .is_ok_and(|current| current == self.snapshot)
        {
            return Err("The workspace file changed before it could be updated.".into());
        }
        replacement
            .persist(path)
            .map_err(|error| error.to_string())?;
        Ok(())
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
    fn workspace_cleanup_preserves_other_state_and_requires_a_successful_backup() {
        let (_dir, scanner, now) = fixture();
        let workspace = scanner
            .jetbrains_config_dir
            .join("IntelliJIdea2026.3/workspace");
        fs::create_dir(&workspace).unwrap();
        let path = workspace.join("project.xml");
        let before = "\u{feff}<?xml version=\"1.0\"?>\r\n<project>\r\n";
        let other =
            r#"<component name="Other"><component name="ChatSessionStateTemp"/></component>"#;
        let chats = r#"<component name="ChatSessionStateTemp"><option value="Chat &amp; history"/></component>"#;
        let original = format!("{before}{other}{chats}\r\n</project>\r\n");
        let expected = format!("{before}{other}\r\n</project>\r\n");
        fs::write(&path, &original).unwrap();
        fs::write(workspace.join("unrelated.xml"), &expected).unwrap();
        fs::write(workspace.join("incomplete.xml"), format!("{before}{chats}")).unwrap();
        set_old(&path, now);
        let window = Duration::from_secs(300);
        let mut state = LegacyState::default();
        let found = state.preview(&scanner, now, window);
        let [item] = found
            .iter()
            .filter(|item| item.workspace_xml)
            .collect::<Vec<_>>()[..]
        else {
            panic!("expected exactly one workspace with removable chats");
        };
        assert_eq!(item.folder, path);
        let ids = [item.id.clone()];
        let failing = FakeBackend::failing("Trash unavailable");
        assert!(matches!(
            state.delete(&ids, false, &failing, now, window).as_slice(),
            [(_, LegacyDeleteOutcome::Failed { .. })]
        ));
        assert_eq!(fs::read_to_string(&path).unwrap(), original);
        let backend = FakeBackend::ok();
        assert!(matches!(
            state.delete(&ids, false, &backend, now, window).as_slice(),
            [(_, LegacyDeleteOutcome::Trashed { .. })]
        ));
        assert_eq!(fs::read_to_string(&path).unwrap(), expected);
        assert_eq!(backend.trashed.borrow().len(), 1);
        assert_eq!(scanner.count(), 3);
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
