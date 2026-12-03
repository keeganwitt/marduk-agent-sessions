use std::collections::{HashMap, HashSet};
use std::fs;
use std::io;
use std::path::{Component, Path, PathBuf};

use rusqlite::{Connection, OpenFlags};
use serde_json::Value;

use super::{CodexAdapter, id_from_file_name, is_date};
use crate::adapter::{ChatWorkspace, NoProgress, ScanResult};
use crate::fs_util::looks_like_uuid;

type OutputDirectories = HashMap<String, HashSet<PathBuf>>;

impl CodexAdapter {
    pub(super) fn desktop_workspaces(&self) -> Result<Vec<ChatWorkspace>, String> {
        let outputs = read_output_directories(&self.home).map_err(|error| error.to_string())?;
        let mut workspaces = Vec::new();
        for (id, directories) in &outputs {
            if directories.len() != 1 {
                continue;
            }
            let Some(folder) = directories.iter().next().and_then(|output| {
                (output.file_name()? == "outputs")
                    .then(|| output.parent())
                    .flatten()
            }) else {
                continue;
            };
            let Some(workspace) = checked_workspace(&self.chats_dir, id, folder) else {
                continue;
            };
            if !mapped_to_another_thread(&outputs, &workspace) {
                workspaces.push(workspace);
            }
        }
        Ok(workspaces)
    }

    pub(super) fn verified_unused_workspaces(
        &self,
        workspaces: &[ChatWorkspace],
    ) -> Result<HashSet<String>, String> {
        let mut scan = ScanResult::empty_complete();
        let rollouts = self.rollouts(&mut scan);
        const INCOMPLETE: &str = "Couldn't read all active and archived Codex sessions.";
        if !scan.complete {
            return Err(INCOMPLETE.into());
        }
        let mut live_ids = HashSet::new();
        let mut recorded_paths = HashSet::new();
        for (path, _) in rollouts {
            let parsed = self
                .read_segment(&path, &NoProgress)
                .map_err(|error| format!("{INCOMPLETE} {}: {error}", path.display()))?
                .parsed;
            let cwd = parsed.cwd.ok_or_else(|| {
                format!(
                    "{INCOMPLETE} Missing working directory in {}.",
                    path.display()
                )
            })?;
            live_ids.insert(
                parsed
                    .id
                    .unwrap_or_else(|| id_from_file_name(&path))
                    .to_ascii_lowercase(),
            );
            recorded_paths.insert(cwd);
            recorded_paths.extend(parsed.turn_directories);
            recorded_paths.extend(parsed.runtime_roots);
        }
        for (id, cwd) in read_thread_locations(&self.home)? {
            live_ids.insert(id.to_ascii_lowercase());
            recorded_paths.insert(cwd);
        }
        let outputs = read_output_directories(&self.home).map_err(|error| error.to_string())?;
        let live_paths: Vec<_> = recorded_paths
            .iter()
            .filter_map(|cwd| resolve_location(Path::new(cwd)))
            .collect();
        Ok(workspaces
            .iter()
            .filter(|workspace| {
                !live_ids.contains(workspace.thread_id.as_str())
                    && !live_paths
                        .iter()
                        .any(|path| path.starts_with(&workspace.resolved))
                    && !mapped_to_another_thread(&outputs, workspace)
                    && outputs.get(&workspace.thread_id).is_none_or(|paths| {
                        paths.len() == 1
                            && paths.iter().any(|path| {
                                path.file_name().is_some_and(|name| name == "outputs")
                                    && path.parent() == Some(&workspace.folder)
                            })
                    })
            })
            .map(|workspace| workspace.thread_id.clone())
            .collect())
    }

    pub(super) fn still_same_workspace(&self, workspace: &ChatWorkspace) -> bool {
        checked_workspace(&self.chats_dir, &workspace.thread_id, &workspace.folder).as_ref()
            == Some(workspace)
    }
}

fn read_output_directories(home: &Path) -> io::Result<OutputDirectories> {
    let data = match fs::read(home.join(".codex-global-state.json")) {
        Ok(data) => data,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(HashMap::new()),
        Err(error) => return Err(error),
    };
    let state: HashMap<String, Value> = serde_json::from_slice(&data)?;
    let mut outputs = OutputDirectories::new();
    for (key, value) in state {
        // Codex Desktop versions have stored this map both directly and under an owner key.
        if key != "thread-projectless-output-directories"
            && !key.starts_with("electron-owner-value:thread-projectless-output-directories:")
        {
            continue;
        }
        let directories: HashMap<String, PathBuf> = serde_json::from_value(value)?;
        for (id, path) in directories {
            if looks_like_uuid(&id) {
                outputs
                    .entry(id.to_ascii_lowercase())
                    .or_default()
                    .insert(path);
            }
        }
    }
    Ok(outputs)
}

fn read_thread_locations(home: &Path) -> Result<Vec<(String, String)>, String> {
    let path = home.join("state_5.sqlite");
    match fs::metadata(&path) {
        Ok(_) => {}
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(format!("Couldn't check the Codex thread database: {error}")),
    }
    let read = || -> rusqlite::Result<Vec<(String, String)>> {
        let connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let mut statement = connection.prepare("SELECT id, cwd FROM threads")?;
        statement
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect()
    };
    read().map_err(|error| format!("Couldn't read the Codex thread database: {error}"))
}

fn mapped_to_another_thread(outputs: &OutputDirectories, workspace: &ChatWorkspace) -> bool {
    outputs.iter().any(|(id, paths)| {
        id != &workspace.thread_id && paths.iter().any(|path| workspace.contains(path))
    })
}

fn checked_workspace(root: &Path, thread_id: &str, folder: &Path) -> Option<ChatWorkspace> {
    if !root.is_absolute() || folder.components().any(|part| part == Component::ParentDir) {
        return None;
    }
    let mut rest = folder.strip_prefix(root).ok()?.components();
    let (Some(Component::Normal(date)), Some(Component::Normal(_)), None) =
        (rest.next(), rest.next(), rest.next())
    else {
        return None;
    };
    chrono::NaiveDate::parse_from_str(date.to_str()?, "%Y-%m-%d").ok()?;
    if !is_date(date) {
        return None;
    }
    for path in [root.parent()?, root, folder.parent()?] {
        ordinary_directory(path)?;
    }
    let metadata = ordinary_directory(folder)?;
    let resolved = folder.canonicalize().ok()?;
    if resolved.parent()?.parent()? != root.canonicalize().ok()? {
        return None;
    }
    Some(ChatWorkspace {
        thread_id: thread_id.to_owned(),
        folder: folder.to_path_buf(),
        resolved,
        created: metadata.created().ok()?,
    })
}

fn ordinary_directory(path: &Path) -> Option<fs::Metadata> {
    let metadata = fs::symlink_metadata(path).ok()?;
    if !metadata.is_dir() || metadata.file_type().is_symlink() {
        return None;
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
        if metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
            return None;
        }
    }
    Some(metadata)
}

fn resolve_location(path: &Path) -> Option<PathBuf> {
    if !path.is_absolute() {
        return None;
    }
    for ancestor in path.ancestors() {
        match ancestor.canonicalize() {
            Ok(resolved) => return Some(resolved.join(path.strip_prefix(ancestor).ok()?)),
            Err(error) if error.kind() == io::ErrorKind::NotFound => {}
            Err(_) => break,
        }
    }
    Some(path.to_path_buf())
}

impl ChatWorkspace {
    pub(crate) fn contains(&self, path: &Path) -> bool {
        path.starts_with(&self.folder)
            || resolve_location(path).is_some_and(|path| path.starts_with(&self.resolved))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::adapter::{AgentAdapter, AgentCommand};
    use crate::catalog::{self, Catalog};
    use crate::delete::{DeleteBackend, DeleteOutcome};
    use serde_json::json;
    use std::cell::RefCell;
    use std::time::{Duration, SystemTime};

    const CHAT: &str = "019e98e4-15db-7de3-af03-a2b011ccb8d4";
    const OTHER: &str = "019e98e4-15db-7de3-af03-a2b011ccb8d5";

    struct Fixture {
        home: tempfile::TempDir,
        chats: PathBuf,
        folder: PathBuf,
    }

    impl Fixture {
        fn new() -> Self {
            let home = tempfile::tempdir().unwrap();
            let chats = home.path().join("Documents/Codex");
            let folder = chats.join("2026-11-06/chat");
            fs::create_dir_all(folder.join("outputs")).unwrap();
            let fixture = Self {
                home,
                chats,
                folder,
            };
            fixture.map(&fixture.folder.join("outputs"));
            fixture
        }

        fn map(&self, output: &Path) {
            fs::write(
                self.home.path().join(".codex-global-state.json"),
                json!({ "electron-owner-value:thread-projectless-output-directories:owner": { CHAT: output } }).to_string(),
            ).unwrap();
        }

        fn adapter(&self) -> CodexAdapter {
            let cli = self
                .home
                .path()
                .join(if cfg!(windows) { "codex.exe" } else { "codex" });
            fs::write(&cli, "").unwrap();
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                fs::set_permissions(&cli, fs::Permissions::from_mode(0o700)).unwrap();
            }
            let mut adapter = CodexAdapter::new(self.home.path().to_path_buf(), Some(cli));
            adapter.chats_dir.clone_from(&self.chats);
            adapter
        }

        fn rollout(&self, id: &str, cwd: &Path, archived: bool) -> PathBuf {
            let directory = if archived {
                "archived_sessions"
            } else {
                "sessions"
            };
            let dir = self.home.path().join(directory);
            fs::create_dir_all(&dir).unwrap();
            let path = dir.join(format!("rollout-2026-11-06-{id}.jsonl"));
            fs::write(
                &path,
                json!({ "type": "session_meta", "payload": { "id": id, "cwd": cwd } }).to_string(),
            )
            .unwrap();
            path
        }

        fn catalog(&self) -> Catalog {
            Catalog::new(vec![Box::new(self.adapter())], Duration::from_secs(300))
        }
    }

    #[derive(Default)]
    struct Backend {
        remove_rollout: Option<PathBuf>,
        trashed: RefCell<Vec<PathBuf>>,
    }

    impl DeleteBackend for Backend {
        fn trash(&self, paths: &[PathBuf]) -> Result<(), String> {
            if let Some(rollout) = &self.remove_rollout {
                assert!(!rollout.exists());
            }
            self.trashed.borrow_mut().extend_from_slice(paths);
            Ok(())
        }

        fn run(&self, _: &AgentCommand) -> Result<(), String> {
            if let Some(rollout) = &self.remove_rollout {
                fs::remove_file(rollout).unwrap();
            }
            Ok(())
        }
    }

    fn later() -> SystemTime {
        SystemTime::now() + Duration::from_secs(600)
    }

    #[test]
    fn workspace_trash_requires_verified_session_deletion() {
        for succeeds in [false, true] {
            let fixture = Fixture::new();
            let rollout = fixture.rollout(CHAT, &fixture.folder, false);
            let catalog = fixture.catalog();
            let uid = catalog::uid(&catalog.scan()[0].sessions[0]);
            let selection = [uid.clone()];
            let preview = catalog.preview(&selection, later());
            assert_eq!(preview[0].workspace_folder.as_ref(), Some(&fixture.folder));
            let backend = Backend {
                remove_rollout: succeeds.then_some(rollout),
                ..Backend::default()
            };
            let (outcomes, workspace) = catalog.delete_with_chat_workspaces(
                &selection,
                &selection,
                &backend,
                later(),
                &|_| {},
            );
            if succeeds {
                assert!(matches!(
                    outcomes[0].1,
                    DeleteOutcome::DeletedByAgent { .. }
                ));
                assert_eq!(workspace[&uid], Ok(()));
                assert_eq!(*backend.trashed.borrow(), [fixture.folder]);
            } else {
                assert!(matches!(outcomes[0].1, DeleteOutcome::Failed { .. }));
                assert!(workspace.is_empty());
                assert!(backend.trashed.borrow().is_empty());
            }
        }
    }

    #[test]
    fn orphan_cleanup_rechecks_archived_sessions_before_trashing() {
        let fixture = Fixture::new();
        let catalog = fixture.catalog();
        assert!(
            catalog
                .preview_orphan_workspaces(SystemTime::now())
                .unwrap()
                .is_empty()
        );
        assert_eq!(
            catalog.preview_orphan_workspaces(later()).unwrap()[0].folder,
            fixture.folder
        );
        let archived = fixture.rollout(OTHER, &fixture.folder.join("missing-subfolder"), true);
        let backend = Backend::default();
        let ids = [CHAT.to_string()];
        assert!(catalog.trash_orphan_workspaces(&ids, &backend, later())[CHAT].is_err());
        assert!(backend.trashed.borrow().is_empty());
        assert!(
            catalog
                .preview_orphan_workspaces(later())
                .unwrap()
                .is_empty()
        );
        fs::remove_file(archived).unwrap();
        assert_eq!(catalog.preview_orphan_workspaces(later()).unwrap().len(), 1);
        assert_eq!(
            catalog.trash_orphan_workspaces(&ids, &backend, later())[CHAT],
            Ok(())
        );
        assert_eq!(*backend.trashed.borrow(), [fixture.folder]);
    }

    #[test]
    fn an_unreadable_rollout_or_database_thread_prevents_orphan_cleanup() {
        let fixture = Fixture::new();
        let catalog = fixture.catalog();
        let damaged = fixture.rollout(OTHER, &fixture.folder, true);
        fs::write(&damaged, "bad rollout").unwrap();
        assert!(catalog.preview_orphan_workspaces(later()).is_err());
        fs::remove_file(damaged).unwrap();
        let db = Connection::open(fixture.home.path().join("state_5.sqlite")).unwrap();
        db.execute_batch("CREATE TABLE threads(id TEXT, cwd TEXT);")
            .unwrap();
        db.execute(
            "INSERT INTO threads VALUES (?1, ?2)",
            (CHAT, fixture.folder.to_str().unwrap()),
        )
        .unwrap();
        assert!(
            catalog
                .preview_orphan_workspaces(later())
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn unmapped_folders_and_mappings_outside_the_exact_chat_path_are_ignored() {
        let fixture = Fixture::new();
        let adapter = fixture.adapter();
        assert_eq!(adapter.chat_workspaces().unwrap().len(), 1);
        fixture.map(&fixture.chats.join("2026-11-06/outputs"));
        assert!(adapter.chat_workspaces().unwrap().is_empty());
        fixture.map(&fixture.folder.join("../chat/outputs"));
        assert!(adapter.chat_workspaces().unwrap().is_empty());
    }

    #[cfg(unix)]
    #[test]
    fn workspace_replaced_by_a_link_after_preview_is_kept() {
        let fixture = Fixture::new();
        let catalog = fixture.catalog();
        assert_eq!(catalog.preview_orphan_workspaces(later()).unwrap().len(), 1);
        let destination = fixture.home.path().join("moved");
        fs::rename(&fixture.folder, &destination).unwrap();
        std::os::unix::fs::symlink(&destination, &fixture.folder).unwrap();
        let backend = Backend::default();
        assert!(
            catalog.trash_orphan_workspaces(&[CHAT.to_string()], &backend, later())[CHAT].is_err()
        );
        assert!(backend.trashed.borrow().is_empty());
    }
}
