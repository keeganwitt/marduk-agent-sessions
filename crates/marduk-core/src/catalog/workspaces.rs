use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::time::SystemTime;

use super::{Catalog, Preview, TaskProgress};
use crate::adapter::{AgentAdapter, ChatWorkspace};
use crate::delete::{DeleteBackend, DeleteOutcome};

#[derive(Default)]
pub(super) struct WorkspacePreviews {
    with_session: HashMap<String, ChatWorkspace>,
    orphans: HashMap<String, ChatWorkspace>,
}

pub struct OrphanWorkspace {
    pub thread_id: String,
    pub folder: std::path::PathBuf,
}

pub type WorkspaceResults = HashMap<String, Result<(), String>>;

const WORKSPACE_CHANGED: &str = "The approved Codex workspace changed or is no longer available.";
const WORKSPACE_IN_USE: &str =
    "A saved Codex session still uses this workspace, or its ownership changed.";

impl Catalog {
    fn workspace_adapter(&self) -> Option<&dyn AgentAdapter> {
        self.adapters
            .iter()
            .find(|adapter| adapter.id() == "codex")
            .map(Box::as_ref)
    }

    pub(super) fn preview_session_workspaces(&self, items: &mut [Preview]) {
        let mut previews = self.workspaces.lock().unwrap();
        previews.with_session.clear();
        let ready = |item: &Preview| {
            item.result.as_ref().is_ok_and(|plan| plan.is_permanent())
                && item
                    .session
                    .as_ref()
                    .is_some_and(|session| session.agent == "codex")
        };
        if !items.iter().any(ready) {
            return;
        }
        let Some(workspaces) = self
            .workspace_adapter()
            .and_then(|adapter| adapter.chat_workspaces().ok())
        else {
            return;
        };
        let workspaces: HashMap<_, _> = workspaces
            .into_iter()
            .map(|workspace| (workspace.thread_id.clone(), workspace))
            .collect();
        for item in items.iter_mut().filter(|item| ready(item)) {
            let session = item.session.as_ref().unwrap();
            if let Some(workspace) = workspaces.get(&session.id.to_ascii_lowercase())
                && session
                    .project_dir
                    .as_deref()
                    .is_some_and(|cwd| workspace.contains(Path::new(cwd)))
            {
                item.workspace_folder = Some(workspace.folder.clone());
                previews
                    .with_session
                    .insert(item.uid.clone(), workspace.clone());
            }
        }
    }

    pub fn delete_with_chat_workspaces(
        &self,
        uids: &[String],
        workspace_uids: &[String],
        backend: &dyn DeleteBackend,
        now: SystemTime,
        report: &dyn Fn(TaskProgress),
    ) -> (Vec<(String, DeleteOutcome)>, WorkspaceResults) {
        self.delete_with_confirmed_files_and_workspaces(
            uids,
            &[],
            workspace_uids,
            backend,
            now,
            report,
        )
    }

    pub fn delete_with_confirmed_files_and_workspaces(
        &self,
        uids: &[String],
        permanent_filesystem_uids: &[String],
        workspace_uids: &[String],
        backend: &dyn DeleteBackend,
        now: SystemTime,
        report: &dyn Fn(TaskProgress),
    ) -> (Vec<(String, DeleteOutcome)>, WorkspaceResults) {
        let mut previews = self.workspaces.lock().unwrap();
        let approved = std::mem::take(&mut previews.with_session);
        let outcomes = self.delete_confirmed_with_progress(
            uids,
            permanent_filesystem_uids,
            backend,
            now,
            report,
        );
        let mut selected = Vec::new();
        let mut results = HashMap::new();
        for (uid, outcome) in &outcomes {
            if workspace_uids.contains(uid)
                && matches!(outcome, DeleteOutcome::DeletedByAgent { .. })
            {
                match approved.get(uid) {
                    Some(workspace) => selected.push((uid.clone(), workspace)),
                    None => {
                        results.insert(uid.clone(), Err(WORKSPACE_CHANGED.into()));
                    }
                }
            }
        }
        results.extend(self.trash_approved_workspaces(selected, backend, None));
        (outcomes, results)
    }

    pub fn orphan_workspace_count(&self, now: SystemTime) -> usize {
        let Some(adapter) = self.workspace_adapter() else {
            return 0;
        };
        let Ok(mut workspaces) = adapter.chat_workspaces() else {
            return 0;
        };
        workspaces.retain(|workspace| self.is_old_workspace(workspace, now));
        if workspaces.is_empty() {
            return 0;
        }
        let Ok(unused) = adapter.unused_chat_workspaces(&workspaces) else {
            return 0;
        };
        workspaces
            .iter()
            .filter(|workspace| unused.contains(&workspace.thread_id))
            .count()
    }

    pub fn preview_orphan_workspaces(
        &self,
        now: SystemTime,
    ) -> Result<Vec<OrphanWorkspace>, String> {
        let mut previews = self.workspaces.lock().unwrap();
        previews.orphans.clear();
        let Some(adapter) = self.workspace_adapter() else {
            return Ok(Vec::new());
        };
        let mut workspaces = adapter.chat_workspaces()?;
        workspaces.retain(|workspace| self.is_old_workspace(workspace, now));
        if workspaces.is_empty() {
            return Ok(Vec::new());
        }
        let unused = adapter.unused_chat_workspaces(&workspaces)?;
        let mut offers = Vec::new();
        for workspace in workspaces {
            if unused.contains(&workspace.thread_id) {
                offers.push(OrphanWorkspace {
                    thread_id: workspace.thread_id.clone(),
                    folder: workspace.folder.clone(),
                });
                previews
                    .orphans
                    .insert(workspace.thread_id.clone(), workspace);
            }
        }
        offers.sort_by(|a, b| a.folder.cmp(&b.folder));
        Ok(offers)
    }

    pub fn trash_orphan_workspaces(
        &self,
        thread_ids: &[String],
        backend: &dyn DeleteBackend,
        now: SystemTime,
    ) -> WorkspaceResults {
        let mut previews = self.workspaces.lock().unwrap();
        let approved = std::mem::take(&mut previews.orphans);
        let mut selected = Vec::new();
        let mut results = HashMap::new();
        for id in thread_ids {
            match approved.get(id) {
                Some(workspace) => selected.push((id.clone(), workspace)),
                None => {
                    results.insert(id.clone(), Err(WORKSPACE_CHANGED.into()));
                }
            }
        }
        results.extend(self.trash_approved_workspaces(selected, backend, Some(now)));
        results
    }

    fn trash_approved_workspaces(
        &self,
        selected: Vec<(String, &ChatWorkspace)>,
        backend: &dyn DeleteBackend,
        orphan_check_time: Option<SystemTime>,
    ) -> WorkspaceResults {
        if selected.is_empty() {
            return HashMap::new();
        }
        let Some(adapter) = self.workspace_adapter() else {
            return selected
                .into_iter()
                .map(|(id, _)| (id, Err(WORKSPACE_CHANGED.into())))
                .collect();
        };
        let workspaces: Vec<_> = selected
            .iter()
            .map(|(_, workspace)| (*workspace).clone())
            .collect();
        let unused = adapter.unused_chat_workspaces(&workspaces);
        let current_orphans = orphan_check_time.map(|_| adapter.chat_workspaces());
        let mut trashed = HashSet::new();
        selected
            .into_iter()
            .map(|(id, workspace)| {
                let result = unused.as_ref().map_err(Clone::clone).and_then(|unused| {
                    if let Some(current) = &current_orphans
                        && !current.as_ref().map_err(Clone::clone)?.contains(workspace)
                    {
                        return Err(WORKSPACE_CHANGED.into());
                    }
                    if !unused.contains(&workspace.thread_id) {
                        return Err(WORKSPACE_IN_USE.into());
                    }
                    if trashed.contains(&workspace.folder) {
                        return Ok(());
                    }
                    if !adapter.is_same_chat_workspace(workspace)
                        || orphan_check_time
                            .is_some_and(|time| !self.is_old_workspace(workspace, time))
                    {
                        return Err(WORKSPACE_CHANGED.into());
                    }
                    backend.trash(std::slice::from_ref(&workspace.folder))?;
                    trashed.insert(workspace.folder.clone());
                    Ok(())
                });
                (id, result)
            })
            .collect()
    }

    fn is_old_workspace(&self, workspace: &ChatWorkspace, now: SystemTime) -> bool {
        now.duration_since(workspace.created)
            .is_ok_and(|age| age >= self.running_window)
            && crate::fs_util::fingerprint(&workspace.folder)
                .is_ok_and(|fingerprint| !fingerprint.is_recent(now, self.running_window))
    }
}
