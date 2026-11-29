//! The rules a person set for one folder when it was connected: subfolders to leave out, the
//! oldest modification to send, and the most pages a PDF may have. They decide which paths are
//! sources, for the backlog and for every later file alike, and the store applies them in SQL.

use std::collections::BTreeSet;
use std::path::PathBuf;

use crate::domain_types::{ContentDigest, DirectoryKey, Timestamp};

#[derive(Clone, Debug, Default, PartialEq, Eq, serde::Serialize)]
pub struct FolderRules {
    /// Each key leaves out its directory and everything below it. Never the root.
    pub excluded_directories: BTreeSet<DirectoryKey>,
    /// A file last modified before this is no source.
    pub modified_since: Option<Timestamp>,
    /// A PDF with more pages is no source, and a content waits until its pages are counted.
    pub maximum_pages: Option<u32>,
}

/// Why a content with files in collecting folders has no source the rules admit.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RuleExclusion {
    ExcludedDirectory,
    ModifiedBefore,
    ExceedsPages,
}

/// One file of a folder whose content the archive lacks, as the review before the folder's
/// decision shows it, so the person sees what each rule would leave out.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FolderFile {
    pub content: ContentDigest,
    /// The directory below the root that holds the file, as `FolderRules::excluded_directories`
    /// names it; the root is the empty key.
    pub directory: DirectoryKey,
    pub relative_path: String,
    pub path: PathBuf,
    pub byte_size: u64,
    pub modified_at: Timestamp,
    /// None for a picture, and for a PDF until `pages_counted`.
    pub page_count: Option<u32>,
    pub pages_counted: bool,
}
