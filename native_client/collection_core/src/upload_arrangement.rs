//! What waits to upload and how a person arranges it: skip a content for good, restore it, or
//! move it to the front. The list is derived from the store, in the order the planner sends.

use std::path::PathBuf;

use crate::domain_types::{ContentDigest, FolderIdentifier, Timestamp};
use crate::folder_rules::RuleExclusion;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum UploadArrangement {
    /// Never upload these contents, whichever path holds them, until restored.
    Skip,
    Restore,
    /// Upload these before anything else, the latest request first. Restores a skipped content.
    Prioritize,
}

/// One content the archive lacks that has a file in a collecting folder.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WaitingUpload {
    pub content: ContentDigest,
    /// The file that would be sent: the first in arrival order among the copies.
    pub folder: FolderIdentifier,
    pub relative_path: String,
    pub path: PathBuf,
    pub byte_size: u64,
    /// The latest modification among the copies.
    pub modified_at: Timestamp,
    pub copies: u64,
    /// Read from a PDF during the survey; None for a picture or before it is read.
    pub page_count: Option<u32>,
    pub disposition: UploadDisposition,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum UploadDisposition {
    Waiting,
    /// A person asked to upload it next.
    Next,
    Uploading,
    /// A submission failed; the collector tries again after `retry_not_before`.
    Retrying {
        failures: u32,
        retry_not_before: Option<Timestamp>,
    },
    Skipped {
        since: Timestamp,
    },
    /// No file of it passes its folder's rules; `rule` is what refuses the file listed.
    HeldByRule {
        rule: RuleExclusion,
    },
}
