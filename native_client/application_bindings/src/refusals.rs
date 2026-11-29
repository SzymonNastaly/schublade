//! Why the application did not start, and why a command or representation request was not
//! carried out: one type per kind of call that holds only what the call can answer, so an
//! application words each with a total switch. No conversion from a core has a wildcard arm.

use archive_access::{ArchiveCondition, DeletionAnswer};
use archive_replica::{DeletionFailure, ReplicaFault};
use collection_core::state_store::StoreOpenFailure;
use collection_core::{CommandRefusal, StartFailure};

use crate::published_status::{FolderReference, origin_host, path_text};

/// Why the application did not start. The application stays open and says so.
#[derive(uniffi::Error, Clone, Debug, PartialEq, Eq)]
pub enum ApplicationStartFailure {
    DataDirectoryUnavailable { detail: String },
    CacheDirectoryUnavailable { detail: String },
    DatabaseInUse,
    DatabaseNewerThanApplication,
    DatabaseUnusable { detail: String },
    WatcherUnavailable { detail: String },
    Unexpected { detail: String },
}

/// What any call can answer, whatever it asked for.
#[derive(uniffi::Error, Clone, Debug, PartialEq, Eq)]
pub enum ApplicationFault {
    Stopped,
    StoreFailed {
        detail: String,
    },
    /// A refusal the command cannot cause, in the core's own sentence.
    Unexpected {
        detail: String,
    },
}

#[derive(uniffi::Error, Clone, Debug, PartialEq, Eq)]
pub enum ConnectionRefusal {
    AddressInvalid,
    TokenRefused,
    TokenInsufficient,
    ArchiveUnreachable,
    ArchiveUnavailable,
    ArchiveFailed,
    NotAnArchive,
    ArchiveOutdated,
    /// The collector's records belong to another archive.
    ArchiveDiffers {
        connected_host: String,
    },
    CredentialStorageFailed {
        detail: String,
    },
    Application {
        fault: ApplicationFault,
    },
}

#[derive(uniffi::Error, Clone, Debug, PartialEq, Eq)]
pub enum EnrollmentRefusal {
    NotADirectory { root: String },
    AlreadyEnrolled { folder: FolderReference },
    OverlapsEnrolledFolder { folder: FolderReference },
    Application { fault: ApplicationFault },
}

#[derive(uniffi::Error, Clone, Debug, PartialEq, Eq)]
pub enum FolderRefusal {
    FolderUnknown,
    Application { fault: ApplicationFault },
}

#[derive(uniffi::Error, Clone, Debug, PartialEq, Eq)]
pub enum DecisionRefusal {
    FolderUnknown,
    SurveyIncomplete { folder: FolderReference },
    AlreadyDecided { folder: FolderReference },
    Application { fault: ApplicationFault },
}

#[derive(uniffi::Error, Clone, Debug, PartialEq, Eq)]
pub enum RepresentationRefusal {
    DocumentUnknown,
    NotAvailableYet,
    ArchiveUnreachable,
    NoLongerArchived,
    CredentialRefused,
    NotConnected,
    ArchiveOutdated,
    ContentDiffers,
    StorageFailed { detail: String },
    Application { fault: ApplicationFault },
}

/// Why a document was not deleted. A document the archive no longer holds counts as deleted.
#[derive(uniffi::Error, Clone, Debug, PartialEq, Eq)]
pub enum DeletionRefusal {
    /// The token's level is below administer, or it sees only a part of the archive: tokens
    /// issued before deletion read only. A new app token deletes.
    NotPermitted,
    /// The archive is still ingesting the document. It can be deleted once that has ended.
    StillIngesting,
    /// The archive is older than deletion. Updating it offers deletion.
    ArchiveOutdated,
    TokenRefused,
    ArchiveUnreachable,
    /// The archive failed, or answered what no archive answers.
    ArchiveFailed,
    /// The copy follows no archive, because this start found no token for it.
    NotConnected,
    Application {
        fault: ApplicationFault,
    },
}

impl From<StartFailure> for ApplicationStartFailure {
    fn from(failure: StartFailure) -> ApplicationStartFailure {
        let detail = failure.to_string();
        match failure {
            StartFailure::Store(StoreOpenFailure::InUse { lock_path: _ }) => ApplicationStartFailure::DatabaseInUse,
            StartFailure::Store(StoreOpenFailure::NewerSchema { found: _, supported: _ }) => {
                ApplicationStartFailure::DatabaseNewerThanApplication
            }
            StartFailure::Store(
                StoreOpenFailure::Unreadable { renamed_to: _ }
                | StoreOpenFailure::Inaccessible(_)
                | StoreOpenFailure::Database(_),
            ) => ApplicationStartFailure::DatabaseUnusable { detail },
            StartFailure::Watcher(_) => ApplicationStartFailure::WatcherUnavailable { detail },
        }
    }
}

impl From<ReplicaFault> for ApplicationStartFailure {
    fn from(fault: ReplicaFault) -> ApplicationStartFailure {
        match fault {
            ReplicaFault::Stopped => ApplicationStartFailure::Unexpected {
                detail: "The replica stopped during start".to_owned(),
            },
            ReplicaFault::StoreFailed { detail } => ApplicationStartFailure::DatabaseUnusable { detail },
        }
    }
}

impl From<ReplicaFault> for ApplicationFault {
    fn from(fault: ReplicaFault) -> ApplicationFault {
        match fault {
            ReplicaFault::Stopped => ApplicationFault::Stopped,
            ReplicaFault::StoreFailed { detail } => ApplicationFault::StoreFailed { detail },
        }
    }
}

impl From<archive_replica::RepresentationRefusal> for RepresentationRefusal {
    fn from(refusal: archive_replica::RepresentationRefusal) -> RepresentationRefusal {
        match refusal {
            archive_replica::RepresentationRefusal::DocumentUnknown => RepresentationRefusal::DocumentUnknown,
            archive_replica::RepresentationRefusal::NotAvailableYet => RepresentationRefusal::NotAvailableYet,
            archive_replica::RepresentationRefusal::ArchiveUnreachable => RepresentationRefusal::ArchiveUnreachable,
            archive_replica::RepresentationRefusal::NoLongerArchived => RepresentationRefusal::NoLongerArchived,
            archive_replica::RepresentationRefusal::CredentialRefused => RepresentationRefusal::CredentialRefused,
            archive_replica::RepresentationRefusal::NotConnected => RepresentationRefusal::NotConnected,
            archive_replica::RepresentationRefusal::ArchiveOutdated => RepresentationRefusal::ArchiveOutdated,
            archive_replica::RepresentationRefusal::ContentDiffers => RepresentationRefusal::ContentDiffers,
            archive_replica::RepresentationRefusal::StorageFailed { detail } => {
                RepresentationRefusal::StorageFailed { detail }
            }
            archive_replica::RepresentationRefusal::Replica(fault) => {
                RepresentationRefusal::Application { fault: fault.into() }
            }
        }
    }
}

/// A deletion's outcome as the person is told it: a document the archive no longer holds is deleted.
pub(crate) fn deletion_outcome(outcome: Result<DeletionAnswer, DeletionFailure>) -> Result<(), DeletionRefusal> {
    match outcome {
        Ok(DeletionAnswer::Deleted | DeletionAnswer::AlreadyGone) => Ok(()),
        Ok(DeletionAnswer::StillIngesting) => Err(DeletionRefusal::StillIngesting),
        Ok(DeletionAnswer::NotPermitted) => Err(DeletionRefusal::NotPermitted),
        Ok(DeletionAnswer::NotOffered) => Err(DeletionRefusal::ArchiveOutdated),
        Err(DeletionFailure::NotConnected) => Err(DeletionRefusal::NotConnected),
        Err(DeletionFailure::Archive(condition)) => Err(match condition {
            ArchiveCondition::CredentialRefused => DeletionRefusal::TokenRefused,
            ArchiveCondition::CredentialInsufficient => DeletionRefusal::NotPermitted,
            ArchiveCondition::RouteUnknown => DeletionRefusal::ArchiveOutdated,
            ArchiveCondition::ServiceUnavailable { retry_after: _ }
            | ArchiveCondition::ConnectionFailed
            | ArchiveCondition::TimedOut => DeletionRefusal::ArchiveUnreachable,
            ArchiveCondition::ServerError | ArchiveCondition::ProtocolViolation { detail: _ } => {
                DeletionRefusal::ArchiveFailed
            }
        }),
    }
}

/// The answer of `GET /api/v1/authorization`.
impl From<ArchiveCondition> for ConnectionRefusal {
    fn from(condition: ArchiveCondition) -> ConnectionRefusal {
        match condition {
            ArchiveCondition::CredentialRefused => ConnectionRefusal::TokenRefused,
            ArchiveCondition::CredentialInsufficient => ConnectionRefusal::TokenInsufficient,
            ArchiveCondition::RouteUnknown => ConnectionRefusal::ArchiveOutdated,
            ArchiveCondition::ServiceUnavailable { retry_after: _ } => ConnectionRefusal::ArchiveUnavailable,
            ArchiveCondition::ConnectionFailed | ArchiveCondition::TimedOut => ConnectionRefusal::ArchiveUnreachable,
            ArchiveCondition::ServerError => ConnectionRefusal::ArchiveFailed,
            ArchiveCondition::ProtocolViolation { detail: _ } => ConnectionRefusal::NotAnArchive,
        }
    }
}

fn unexpected(refusal: &CommandRefusal) -> ApplicationFault {
    ApplicationFault::Unexpected {
        detail: refusal.to_string(),
    }
}

/// The refusal of a status read or locked-origin read.
pub(crate) fn application_fault(refusal: CommandRefusal) -> ApplicationFault {
    match refusal {
        CommandRefusal::CollectorStopped => ApplicationFault::Stopped,
        CommandRefusal::StoreFailed { detail } => ApplicationFault::StoreFailed { detail },
        refusal @ (CommandRefusal::ArchiveAddressInvalid { .. }
        | CommandRefusal::ArchiveOriginDiffers { .. }
        | CommandRefusal::CredentialStorageFailed { .. }
        | CommandRefusal::FolderRootNotADirectory { .. }
        | CommandRefusal::FolderAlreadyEnrolled { .. }
        | CommandRefusal::FolderOverlapsEnrolledFolder { .. }
        | CommandRefusal::FolderUnknown { .. }
        | CommandRefusal::SurveyIncomplete { .. }
        | CommandRefusal::BacklogAlreadyDecided { .. }
        | CommandRefusal::IdleTimeout) => unexpected(&refusal),
    }
}

pub(crate) fn collector_connection_refusal(refusal: CommandRefusal) -> ConnectionRefusal {
    match refusal {
        CommandRefusal::ArchiveAddressInvalid { detail: _ } => ConnectionRefusal::AddressInvalid,
        CommandRefusal::ArchiveOriginDiffers { connected_origin } => ConnectionRefusal::ArchiveDiffers {
            connected_host: origin_host(&connected_origin),
        },
        CommandRefusal::CredentialStorageFailed { detail } => ConnectionRefusal::CredentialStorageFailed { detail },
        CommandRefusal::CollectorStopped => ApplicationFault::Stopped.into(),
        CommandRefusal::StoreFailed { detail } => ApplicationFault::StoreFailed { detail }.into(),
        refusal @ (CommandRefusal::FolderRootNotADirectory { .. }
        | CommandRefusal::FolderAlreadyEnrolled { .. }
        | CommandRefusal::FolderOverlapsEnrolledFolder { .. }
        | CommandRefusal::FolderUnknown { .. }
        | CommandRefusal::SurveyIncomplete { .. }
        | CommandRefusal::BacklogAlreadyDecided { .. }
        | CommandRefusal::IdleTimeout) => unexpected(&refusal).into(),
    }
}

/// `reference` reads the folder a refusal names from the status. Its fault becomes the refusal.
pub(crate) fn enrollment_refusal(
    refusal: CommandRefusal,
    reference: impl Fn(collection_core::FolderIdentifier) -> Result<FolderReference, ApplicationFault>,
) -> EnrollmentRefusal {
    match refusal {
        CommandRefusal::FolderRootNotADirectory { root } => EnrollmentRefusal::NotADirectory { root: path_text(&root) },
        CommandRefusal::FolderAlreadyEnrolled { folder } => reference(folder)
            .map_or_else(EnrollmentRefusal::from, |folder| EnrollmentRefusal::AlreadyEnrolled {
                folder,
            }),
        CommandRefusal::FolderOverlapsEnrolledFolder { folder } => reference(folder)
            .map_or_else(EnrollmentRefusal::from, |folder| {
                EnrollmentRefusal::OverlapsEnrolledFolder { folder }
            }),
        CommandRefusal::CollectorStopped => ApplicationFault::Stopped.into(),
        CommandRefusal::StoreFailed { detail } => ApplicationFault::StoreFailed { detail }.into(),
        refusal @ (CommandRefusal::ArchiveAddressInvalid { .. }
        | CommandRefusal::ArchiveOriginDiffers { .. }
        | CommandRefusal::CredentialStorageFailed { .. }
        | CommandRefusal::FolderUnknown { .. }
        | CommandRefusal::SurveyIncomplete { .. }
        | CommandRefusal::BacklogAlreadyDecided { .. }
        | CommandRefusal::IdleTimeout) => unexpected(&refusal).into(),
    }
}

pub(crate) fn folder_refusal(refusal: CommandRefusal) -> FolderRefusal {
    match refusal {
        CommandRefusal::FolderUnknown { folder: _ } => FolderRefusal::FolderUnknown,
        CommandRefusal::CollectorStopped => ApplicationFault::Stopped.into(),
        CommandRefusal::StoreFailed { detail } => ApplicationFault::StoreFailed { detail }.into(),
        refusal @ (CommandRefusal::ArchiveAddressInvalid { .. }
        | CommandRefusal::ArchiveOriginDiffers { .. }
        | CommandRefusal::CredentialStorageFailed { .. }
        | CommandRefusal::FolderRootNotADirectory { .. }
        | CommandRefusal::FolderAlreadyEnrolled { .. }
        | CommandRefusal::FolderOverlapsEnrolledFolder { .. }
        | CommandRefusal::SurveyIncomplete { .. }
        | CommandRefusal::BacklogAlreadyDecided { .. }
        | CommandRefusal::IdleTimeout) => unexpected(&refusal).into(),
    }
}

/// `reference` reads the folder a refusal names from the status. Its fault becomes the refusal.
pub(crate) fn decision_refusal(
    refusal: CommandRefusal,
    reference: impl Fn(collection_core::FolderIdentifier) -> Result<FolderReference, ApplicationFault>,
) -> DecisionRefusal {
    match refusal {
        CommandRefusal::FolderUnknown { folder: _ } => DecisionRefusal::FolderUnknown,
        CommandRefusal::SurveyIncomplete { folder } => reference(folder).map_or_else(DecisionRefusal::from, |folder| {
            DecisionRefusal::SurveyIncomplete { folder }
        }),
        CommandRefusal::BacklogAlreadyDecided { folder } => reference(folder)
            .map_or_else(DecisionRefusal::from, |folder| DecisionRefusal::AlreadyDecided {
                folder,
            }),
        CommandRefusal::CollectorStopped => ApplicationFault::Stopped.into(),
        CommandRefusal::StoreFailed { detail } => ApplicationFault::StoreFailed { detail }.into(),
        refusal @ (CommandRefusal::ArchiveAddressInvalid { .. }
        | CommandRefusal::ArchiveOriginDiffers { .. }
        | CommandRefusal::CredentialStorageFailed { .. }
        | CommandRefusal::FolderRootNotADirectory { .. }
        | CommandRefusal::FolderAlreadyEnrolled { .. }
        | CommandRefusal::FolderOverlapsEnrolledFolder { .. }
        | CommandRefusal::IdleTimeout) => unexpected(&refusal).into(),
    }
}

/// UniFFI exports an error only with `Display`. The text is for a log, because an application
/// words each case itself.
macro_rules! exported_error {
    ($($error:ty),+) => {$(
        impl std::fmt::Display for $error {
            fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
                write!(formatter, "{self:?}")
            }
        }

        impl std::error::Error for $error {}
    )+};
}

exported_error!(
    ApplicationStartFailure,
    ApplicationFault,
    ConnectionRefusal,
    EnrollmentRefusal,
    FolderRefusal,
    DecisionRefusal,
    RepresentationRefusal,
    DeletionRefusal
);

macro_rules! from_application_fault {
    ($($refusal:ident),+) => {$(
        impl From<ApplicationFault> for $refusal {
            fn from(fault: ApplicationFault) -> $refusal {
                $refusal::Application { fault }
            }
        }
    )+};
}

from_application_fault!(
    ConnectionRefusal,
    EnrollmentRefusal,
    FolderRefusal,
    DecisionRefusal,
    RepresentationRefusal,
    DeletionRefusal
);
