//! The waiting uploads and their arrangement as the applications read them: no `..` and no
//! wildcard arm, so a field the core adds fails to compile here.

use std::time::SystemTime;

use crate::published_status::{FolderIdentifier, system_time};

/// A folder's rules: subfolders left out, the oldest modification sent, and the most pages a PDF
/// may have. They apply to the backlog and to every later file of the folder.
#[derive(uniffi::Record, Clone, Debug, Default, PartialEq, Eq)]
pub struct FolderRules {
    /// Directories below the root, as `FolderFile::directory` names them; each takes its subtree.
    pub excluded_directories: Vec<String>,
    pub modified_since: Option<SystemTime>,
    pub maximum_pages: Option<u32>,
}

/// Why a waiting file uploads not: the first rule of its folder that refuses it.
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum RuleExclusion {
    ExcludedDirectory,
    ModifiedBefore,
    ExceedsPages,
}

/// One file of a folder whose content the archive lacks, for the review before the decision.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct FolderFile {
    pub content: String,
    /// Below the root, with `/` between parts; empty for the root itself.
    pub directory: String,
    pub relative_path: String,
    pub path: String,
    pub byte_size: u64,
    pub modified_at: SystemTime,
    pub page_count: Option<u32>,
    pub pages_counted: bool,
}

pub(crate) fn publish_folder_rules(rules: collection_core::FolderRules) -> FolderRules {
    let collection_core::FolderRules {
        excluded_directories,
        modified_since,
        maximum_pages,
    } = rules;
    FolderRules {
        excluded_directories: excluded_directories
            .iter()
            .map(|directory| directory.as_str().to_owned())
            .collect(),
        modified_since: modified_since.map(system_time),
        maximum_pages,
    }
}

/// The rules an application sends. A modification time before 1970 counts as none.
pub(crate) fn core_folder_rules(rules: FolderRules) -> collection_core::FolderRules {
    let FolderRules {
        excluded_directories,
        modified_since,
        maximum_pages,
    } = rules;
    collection_core::FolderRules {
        excluded_directories: excluded_directories
            .into_iter()
            .map(collection_core::domain_types::DirectoryKey::from_stored_text)
            .collect(),
        modified_since: modified_since
            .and_then(|since| since.duration_since(SystemTime::UNIX_EPOCH).ok())
            .map(|elapsed| collection_core::Timestamp(i64::try_from(elapsed.as_millis()).unwrap_or(i64::MAX))),
        maximum_pages,
    }
}

pub(crate) fn publish_folder_file(file: collection_core::FolderFile) -> FolderFile {
    let collection_core::FolderFile {
        content,
        directory,
        relative_path,
        path,
        byte_size,
        modified_at,
        page_count,
        pages_counted,
    } = file;
    FolderFile {
        content: content.hexadecimal(),
        directory: directory.as_str().to_owned(),
        relative_path,
        path: path.to_string_lossy().into_owned(),
        byte_size,
        modified_at: system_time(modified_at),
        page_count,
        pages_counted,
    }
}

#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct WaitingUpload {
    /// The SHA-256 of the content in lowercase hexadecimal, which `arrange_uploads` names.
    pub content: String,
    pub folder: FolderIdentifier,
    /// Below the folder's root, with `/` between its parts.
    pub relative_path: String,
    pub path: String,
    pub byte_size: u64,
    pub modified_at: SystemTime,
    /// Files in the collecting folders that hold the same bytes.
    pub copies: u64,
    pub page_count: Option<u32>,
    pub disposition: UploadDisposition,
}

#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum UploadDisposition {
    Waiting,
    Next,
    Uploading,
    Retrying {
        failures: u32,
        retry_not_before: Option<SystemTime>,
    },
    Skipped {
        since: SystemTime,
    },
    HeldByRule {
        rule: RuleExclusion,
    },
}

#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum UploadArrangement {
    Skip,
    Restore,
    Prioritize,
}

impl From<UploadArrangement> for collection_core::UploadArrangement {
    fn from(arrangement: UploadArrangement) -> collection_core::UploadArrangement {
        match arrangement {
            UploadArrangement::Skip => collection_core::UploadArrangement::Skip,
            UploadArrangement::Restore => collection_core::UploadArrangement::Restore,
            UploadArrangement::Prioritize => collection_core::UploadArrangement::Prioritize,
        }
    }
}

pub(crate) fn publish_waiting_upload(upload: collection_core::WaitingUpload) -> WaitingUpload {
    let collection_core::WaitingUpload {
        content,
        folder,
        relative_path,
        path,
        byte_size,
        modified_at,
        copies,
        page_count,
        disposition,
    } = upload;
    WaitingUpload {
        content: content.hexadecimal(),
        folder: folder.into(),
        relative_path,
        path: path.to_string_lossy().into_owned(),
        byte_size,
        modified_at: system_time(modified_at),
        copies,
        page_count,
        disposition: match disposition {
            collection_core::UploadDisposition::Waiting => UploadDisposition::Waiting,
            collection_core::UploadDisposition::Next => UploadDisposition::Next,
            collection_core::UploadDisposition::Uploading => UploadDisposition::Uploading,
            collection_core::UploadDisposition::Retrying {
                failures,
                retry_not_before,
            } => UploadDisposition::Retrying {
                failures,
                retry_not_before: retry_not_before.map(system_time),
            },
            collection_core::UploadDisposition::Skipped { since } => UploadDisposition::Skipped {
                since: system_time(since),
            },
            collection_core::UploadDisposition::HeldByRule { rule } => UploadDisposition::HeldByRule {
                rule: match rule {
                    collection_core::RuleExclusion::ExcludedDirectory => RuleExclusion::ExcludedDirectory,
                    collection_core::RuleExclusion::ModifiedBefore => RuleExclusion::ModifiedBefore,
                    collection_core::RuleExclusion::ExceedsPages => RuleExclusion::ExceedsPages,
                },
            },
        },
    }
}
