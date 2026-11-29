//! The waiting uploads and their arrangement as the applications read them: no `..` and no
//! wildcard arm, so a field the core adds fails to compile here.

use std::time::SystemTime;

use crate::published_status::{FolderIdentifier, system_time};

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
        },
    }
}
