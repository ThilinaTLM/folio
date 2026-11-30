//! The folder/file graph of a tree (the owner's, or what a share exposes), with path lookups.
use crate::names::{is_id, join_path, normalize_path, split_path};
use crate::util::locale_cmp;
use crate::wire::{FileDto, FolderDto};
use std::collections::HashMap;

#[derive(Debug, Clone)]
pub enum Item {
    Folder { folder: FolderDto, path: String },
    File { file: FileDto, path: String },
}

impl Item {
    pub fn id(&self) -> &str {
        match self {
            Item::Folder { folder, .. } => &folder.id,
            Item::File { file, .. } => &file.id,
        }
    }
    pub fn path(&self) -> &str {
        match self {
            Item::Folder { path, .. } | Item::File { path, .. } => path,
        }
    }
    pub fn name(&self) -> &str {
        match self {
            Item::Folder { folder, .. } => &folder.name,
            Item::File { file, .. } => &file.name,
        }
    }
    pub fn is_folder(&self) -> bool {
        matches!(self, Item::Folder { .. })
    }
}

#[derive(Default)]
struct Bucket {
    folders: HashMap<String, FolderDto>,
    files: HashMap<String, FileDto>,
}

pub struct TreeIndex {
    pub root_id: String,
    folders: HashMap<String, FolderDto>,
    files: HashMap<String, FileDto>,
    kids: HashMap<String, Bucket>,
}

impl TreeIndex {
    pub fn new(root_id: &str, folders: Vec<FolderDto>, files: Vec<FileDto>) -> TreeIndex {
        let mut t = TreeIndex {
            root_id: root_id.to_string(),
            folders: HashMap::new(),
            files: HashMap::new(),
            kids: HashMap::new(),
        };
        for f in folders {
            t.add_folder(f);
        }
        for f in files {
            t.add_file(f);
        }
        t
    }

    pub fn add_folder(&mut self, f: FolderDto) {
        self.folders.insert(f.id.clone(), f.clone());
        if let Some(parent) = &f.parent_id
            && f.id != self.root_id
        {
            self.kids
                .entry(parent.clone())
                .or_default()
                .folders
                .insert(f.name.clone(), f);
        }
    }

    pub fn add_file(&mut self, f: FileDto) {
        self.files.insert(f.id.clone(), f.clone());
        self.kids
            .entry(f.folder_id.clone())
            .or_default()
            .files
            .insert(f.name.clone(), f);
    }

    pub fn remove_file(&mut self, id: &str) {
        if let Some(f) = self.files.remove(id)
            && let Some(b) = self.kids.get_mut(&f.folder_id)
        {
            b.files.remove(&f.name);
        }
    }

    pub fn remove_folder(&mut self, id: &str) {
        let Some(f) = self.folders.get(id).cloned() else {
            return;
        };
        for c in self.children(id) {
            match c {
                Item::Folder { folder, .. } => self.remove_folder(&folder.id),
                Item::File { file, .. } => self.remove_file(&file.id),
            }
        }
        self.folders.remove(id);
        if let Some(p) = &f.parent_id
            && let Some(b) = self.kids.get_mut(p)
        {
            b.folders.remove(&f.name);
        }
        self.kids.remove(id);
    }

    /// Move or rename a folder in the index, keeping what is inside it.
    pub fn replace_folder(&mut self, f: FolderDto) {
        if let Some(old) = self.folders.get(&f.id).cloned()
            && let Some(b) = old.parent_id.as_ref().and_then(|p| self.kids.get_mut(p))
        {
            b.folders.remove(&old.name);
        }
        self.add_folder(f);
    }

    pub fn root(&self) -> &FolderDto {
        &self.folders[&self.root_id]
    }
    pub fn folder(&self, id: &str) -> Option<&FolderDto> {
        self.folders.get(id)
    }
    pub fn all_files(&self) -> Vec<&FileDto> {
        self.files.values().collect()
    }

    pub fn path_of(&self, id: &str) -> String {
        let mut segs: Vec<&str> = Vec::new();
        let mut cur: Option<&str> = Some(id);
        if let Some(f) = self.files.get(id) {
            segs.push(&f.name);
            cur = Some(&f.folder_id);
        }
        while let Some(c) = cur {
            if c == self.root_id {
                break;
            }
            let Some(d) = self.folders.get(c) else { break };
            segs.push(&d.name);
            cur = d.parent_id.as_deref();
        }
        segs.reverse();
        format!("/{}", segs.join("/"))
    }

    pub fn child_folder(&self, parent: &str, name: &str) -> Option<&FolderDto> {
        self.kids.get(parent)?.folders.get(name)
    }
    pub fn child_file(&self, parent: &str, name: &str) -> Option<&FileDto> {
        self.kids.get(parent)?.files.get(name)
    }

    /// Folders first, then files, each sorted by name.
    pub fn children(&self, folder_id: &str) -> Vec<Item> {
        let Some(b) = self.kids.get(folder_id) else {
            return Vec::new();
        };
        let base = self.path_of(folder_id);
        let mut folders: Vec<&FolderDto> = b.folders.values().collect();
        folders.sort_by(|a, c| locale_cmp(&a.name, &c.name));
        let mut files: Vec<&FileDto> = b.files.values().collect();
        files.sort_by(|a, c| locale_cmp(&a.name, &c.name));
        let mut out: Vec<Item> = folders
            .into_iter()
            .map(|folder| Item::Folder {
                path: join_path(&[&base, &folder.name]),
                folder: folder.clone(),
            })
            .collect();
        out.extend(files.into_iter().map(|file| Item::File {
            path: join_path(&[&base, &file.name]),
            file: file.clone(),
        }));
        out
    }

    /// A Folio path (`/a/b.md`, relative paths count from the root) or an id (`f_…`, `d_…`).
    pub fn resolve(&self, r: &str) -> Option<Item> {
        if is_id('d', r) || is_id('f', r) {
            if let Some(folder) = self.folders.get(r) {
                return Some(Item::Folder {
                    folder: folder.clone(),
                    path: self.path_of(r),
                });
            }
            return self.files.get(r).map(|file| Item::File {
                file: file.clone(),
                path: self.path_of(r),
            });
        }
        let norm = normalize_path(r);
        let segs = split_path(&norm);
        let mut cur = self.root();
        if segs.is_empty() {
            return Some(Item::Folder {
                folder: cur.clone(),
                path: "/".into(),
            });
        }
        for (i, name) in segs.iter().enumerate() {
            let last = i == segs.len() - 1;
            if let Some(d) = self.child_folder(&cur.id, name) {
                if last {
                    return Some(Item::Folder {
                        folder: d.clone(),
                        path: self.path_of(&d.id),
                    });
                }
                cur = d;
                continue;
            }
            let f = if last {
                self.child_file(&cur.id, name)
            } else {
                None
            };
            return f.map(|file| Item::File {
                file: file.clone(),
                path: self.path_of(&file.id),
            });
        }
        None
    }

    /// Every item below a folder, depth first.
    pub fn walk(&self, folder_id: &str) -> Vec<Item> {
        let mut out = Vec::new();
        for c in self.children(folder_id) {
            let sub = if let Item::Folder { folder, .. } = &c {
                Some(folder.id.clone())
            } else {
                None
            };
            out.push(c);
            if let Some(id) = sub {
                out.extend(self.walk(&id));
            }
        }
        out
    }
}
