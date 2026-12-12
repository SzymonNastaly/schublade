use crate::{DocumentIdentifier, Library, replica_handle};
use archive_access::ArchiveCondition;
use archive_replica::CategoryReviewAnswer;
use std::sync::Arc;

#[derive(uniffi::Enum, Clone, Debug, PartialEq, Eq)]
pub enum CategoryReview {
    Suggest {
        only_other: bool,
    },
    Apply {
        revision: u64,
        current: Option<String>,
        proposed: String,
    },
}

#[derive(uniffi::Enum, Clone, Debug, PartialEq, Eq)]
pub enum CategoryReviewResult {
    Suggestion {
        revision: u64,
        title: Option<String>,
        current: Option<String>,
        proposed: String,
    },
    Unchanged,
    Skipped,
    Applied,
    TooManyCategories,
    ArchiveOutdated,
    NotPermitted,
    Unavailable,
}

#[uniffi::export]
impl Library {
    pub async fn review_category(
        self: Arc<Self>,
        document: DocumentIdentifier,
        request: CategoryReview,
    ) -> CategoryReviewResult {
        blocking::unblock(move || {
            let Ok(replica) = replica_handle(&self.core) else {
                return CategoryReviewResult::Unavailable;
            };
            let Some(identifier) = archive_access::DocumentIdentifier::parse(&document.value) else {
                return CategoryReviewResult::Skipped;
            };
            let request = match request {
                CategoryReview::Suggest { only_other } => archive_replica::CategoryReview::Suggest { only_other },
                CategoryReview::Apply {
                    revision,
                    current,
                    proposed,
                } => archive_replica::CategoryReview::Apply {
                    revision,
                    current,
                    proposed,
                },
            };
            match replica.review_category(&identifier, &request) {
                Ok(CategoryReviewAnswer::Suggestion {
                    revision,
                    title,
                    current,
                    proposed,
                }) => CategoryReviewResult::Suggestion {
                    revision,
                    title,
                    current,
                    proposed,
                },
                Ok(CategoryReviewAnswer::Unchanged) => CategoryReviewResult::Unchanged,
                Ok(CategoryReviewAnswer::Skipped) => CategoryReviewResult::Skipped,
                Ok(CategoryReviewAnswer::Applied) => CategoryReviewResult::Applied,
                Ok(CategoryReviewAnswer::TooManyCategories) => CategoryReviewResult::TooManyCategories,
                Err(ArchiveCondition::RouteUnknown) => CategoryReviewResult::ArchiveOutdated,
                Err(ArchiveCondition::CredentialInsufficient | ArchiveCondition::CredentialRefused) => {
                    CategoryReviewResult::NotPermitted
                }
                Err(_) => CategoryReviewResult::Unavailable,
            }
        })
        .await
    }
}
