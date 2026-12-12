//! A suggestion is read once and can be applied only to the same revision of the document.
use archive_access::{ArchiveCondition, ArchiveExchange, DocumentIdentifier};

#[derive(serde::Serialize, serde::Deserialize, Debug)]
#[serde(tag = "action", rename_all = "snake_case")]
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

#[derive(serde::Deserialize, Debug, PartialEq, Eq)]
#[serde(tag = "result", rename_all = "snake_case")]
pub enum CategoryReviewAnswer {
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
}

pub(crate) fn review_category(
    exchange: &ArchiveExchange,
    document: &DocumentIdentifier,
    request: &CategoryReview,
) -> Result<CategoryReviewAnswer, ArchiveCondition> {
    let path = format!("/api/v1/documents/{}/category_review", document.as_str());
    let body = serde_json::to_vec(request).expect("a category review consists of strings, booleans and integers");
    let response = exchange.post_json(&path, &body)?;
    match response.status() {
        404 | 405 => Err(ArchiveCondition::RouteUnknown),
        422 => Ok(CategoryReviewAnswer::TooManyCategories),
        200 => {
            let answer: CategoryReviewAnswer =
                serde_json::from_str(response.body()).map_err(|_| response.protocol_violation())?;
            match (request, &answer) {
                (_, CategoryReviewAnswer::Skipped)
                | (
                    CategoryReview::Suggest { .. },
                    CategoryReviewAnswer::Suggestion { .. } | CategoryReviewAnswer::Unchanged,
                )
                | (CategoryReview::Apply { .. }, CategoryReviewAnswer::Applied) => Ok(answer),
                _ => Err(response.protocol_violation()),
            }
        }
        _ => Err(response.protocol_violation()),
    }
}
