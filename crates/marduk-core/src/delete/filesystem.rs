use std::cmp::Reverse;
use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

#[derive(Debug, PartialEq, Eq)]
pub(crate) struct FilesystemDelete {
    paths: Vec<PathBuf>,
    entries: BTreeMap<PathBuf, Entry>,
}

#[derive(Debug, PartialEq, Eq)]
struct Entry {
    resolved_parent: PathBuf,
    state: FileState,
}

#[derive(Debug, PartialEq, Eq)]
struct FileState {
    kind: EntryKind,
    identity: (u64, u128),
    len: u64,
    modified: std::time::SystemTime,
    changed: (i64, i64),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum EntryKind {
    File,
    Directory,
    #[cfg(windows)]
    DirectoryLink,
}

impl FilesystemDelete {
    pub(crate) fn capture(paths: &[PathBuf]) -> io::Result<Self> {
        let mut entries = BTreeMap::new();
        for path in paths {
            let mut pending = vec![path.clone()];
            while let Some(path) = pending.pop() {
                if entries.contains_key(&path) {
                    continue;
                }
                let resolved_parent = resolved_parent(&path)?;
                let state = file_state(&path)?;
                if state.kind == EntryKind::Directory {
                    for entry in fs::read_dir(&path)? {
                        pending.push(entry?.path());
                    }
                }
                entries.insert(
                    path,
                    Entry {
                        resolved_parent,
                        state,
                    },
                );
            }
        }
        Ok(Self {
            paths: paths.to_vec(),
            entries,
        })
    }

    pub(crate) fn stats(&self) -> (u64, usize, Option<std::time::SystemTime>) {
        let mut size_bytes = 0u64;
        let mut file_count = 0usize;
        let mut newest_file: Option<std::time::SystemTime> = None;
        let mut newest_dir: Option<std::time::SystemTime> = None;
        for entry in self.entries.values() {
            if entry.state.kind != EntryKind::Directory {
                size_bytes = size_bytes.saturating_add(entry.state.len);
                file_count += 1;
                newest_file = Some(match newest_file {
                    Some(current) if current >= entry.state.modified => current,
                    _ => entry.state.modified,
                });
            } else {
                newest_dir = Some(match newest_dir {
                    Some(current) if current >= entry.state.modified => current,
                    _ => entry.state.modified,
                });
            }
        }
        (size_bytes, file_count, newest_file.or(newest_dir))
    }

    pub(crate) fn remove(&self, primary_file: &Path, roots: &[PathBuf]) -> Result<(), String> {
        let roots: Vec<_> = roots
            .iter()
            .filter_map(|root| root.canonicalize().ok())
            .collect();
        if let Some((path, _)) = self.entries.iter().find(|(_, entry)| {
            !roots
                .iter()
                .any(|root| entry.resolved_parent.starts_with(root))
        }) {
            return Err(format!(
                "Could not permanently delete {} because it is outside the session folders.",
                path.display()
            ));
        }
        let mut ordered: Vec<_> = self.entries.iter().collect();
        ordered.sort_by_key(|(path, _)| {
            (
                primary_file.starts_with(path),
                Reverse(path.components().count()),
            )
        });
        for (path, entry) in ordered {
            Self::remove_entry(path, entry).map_err(|error| {
                format!("Could not permanently delete {}: {error}", path.display())
            })?;
        }
        Ok(())
    }

    fn remove_entry(path: &Path, approved: &Entry) -> io::Result<()> {
        let current = file_state(path)?;
        // Removing children changes their directory's metadata. remove_dir still requires it to be empty.
        let same_entry = if approved.state.kind == EntryKind::Directory {
            current.kind == EntryKind::Directory && current.identity == approved.state.identity
        } else {
            current == approved.state
        };
        if !same_entry || resolved_parent(path)? != approved.resolved_parent {
            return Err(io::Error::other("the path changed after confirmation"));
        }
        match current.kind {
            EntryKind::File => fs::remove_file(path),
            EntryKind::Directory => fs::remove_dir(path),
            #[cfg(windows)]
            EntryKind::DirectoryLink => fs::remove_dir(path),
        }
    }
}

fn resolved_parent(path: &Path) -> io::Result<PathBuf> {
    path.parent()
        .ok_or_else(|| io::Error::other("the path has no parent"))?
        .canonicalize()
}

#[cfg(unix)]
fn file_state(path: &Path) -> io::Result<FileState> {
    use std::os::unix::fs::MetadataExt;

    let metadata = fs::symlink_metadata(path)?;
    Ok(FileState {
        kind: if metadata.is_dir() {
            EntryKind::Directory
        } else {
            EntryKind::File
        },
        identity: (metadata.dev(), metadata.ino().into()),
        len: metadata.len(),
        modified: metadata.modified()?,
        changed: (metadata.ctime(), metadata.ctime_nsec()),
    })
}

#[cfg(windows)]
fn file_state(path: &Path) -> io::Result<FileState> {
    use std::mem::size_of;
    use std::os::windows::fs::OpenOptionsExt;
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Storage::FileSystem::{
        FILE_ATTRIBUTE_DIRECTORY, FILE_ATTRIBUTE_REPARSE_POINT, FILE_BASIC_INFO,
        FILE_FLAG_BACKUP_SEMANTICS, FILE_FLAG_OPEN_REPARSE_POINT, FILE_ID_INFO,
        FILE_READ_ATTRIBUTES, FileBasicInfo, FileIdInfo, GetFileInformationByHandleEx,
    };

    let file = fs::OpenOptions::new()
        .access_mode(FILE_READ_ATTRIBUTES)
        .custom_flags(FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT)
        .open(path)?;
    let metadata = file.metadata()?;
    let mut basic = FILE_BASIC_INFO::default();
    let mut id = FILE_ID_INFO::default();
    // Each output buffer matches the layout required by its Win32 information class.
    let ok = unsafe {
        GetFileInformationByHandleEx(
            file.as_raw_handle(),
            FileBasicInfo,
            (&mut basic as *mut FILE_BASIC_INFO).cast(),
            size_of::<FILE_BASIC_INFO>() as u32,
        ) != 0
            && GetFileInformationByHandleEx(
                file.as_raw_handle(),
                FileIdInfo,
                (&mut id as *mut FILE_ID_INFO).cast(),
                size_of::<FILE_ID_INFO>() as u32,
            ) != 0
    };
    if !ok {
        return Err(io::Error::last_os_error());
    }
    let kind = if basic.FileAttributes & FILE_ATTRIBUTE_DIRECTORY == 0 {
        EntryKind::File
    } else if basic.FileAttributes & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
        EntryKind::DirectoryLink
    } else {
        EntryKind::Directory
    };
    Ok(FileState {
        kind,
        identity: (
            id.VolumeSerialNumber,
            u128::from_ne_bytes(id.FileId.Identifier),
        ),
        len: metadata.len(),
        modified: metadata.modified()?,
        changed: (basic.ChangeTime, 0),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capture_detects_replacement_with_the_same_length_and_modified_time() {
        let temp = tempfile::tempdir().unwrap();
        let transcript = temp.path().join("session.jsonl");
        let replacement = temp.path().join("replacement.jsonl");
        fs::write(&transcript, "original").unwrap();
        fs::write(&replacement, "replaced").unwrap();
        let modified =
            filetime::FileTime::from_last_modification_time(&fs::metadata(&transcript).unwrap());
        filetime::set_file_mtime(&replacement, modified).unwrap();
        let paths = std::slice::from_ref(&transcript);
        let preview = FilesystemDelete::capture(paths).unwrap();
        fs::rename(&transcript, temp.path().join("original.jsonl")).unwrap();
        fs::rename(replacement, &transcript).unwrap();

        let current = FilesystemDelete::capture(paths).unwrap();
        let original = &preview.entries[&transcript].state;
        let replacement = &current.entries[&transcript].state;
        assert_eq!(original.len, replacement.len);
        assert_eq!(original.modified, replacement.modified);
        assert_ne!(original.identity, replacement.identity);
        assert_ne!(preview, current);
    }

    #[test]
    fn removal_leaves_entries_created_after_capture() {
        let temp = tempfile::tempdir().unwrap();
        let folder = temp.path().join("session");
        fs::create_dir(&folder).unwrap();
        let child = folder.join("new.jsonl");
        let preview = FilesystemDelete::capture(std::slice::from_ref(&folder)).unwrap();
        fs::write(&child, "new activity").unwrap();

        assert!(
            preview
                .remove(&folder, &[temp.path().to_path_buf()])
                .is_err()
        );
        assert_eq!(fs::read_to_string(child).unwrap(), "new activity");
    }
}
