//! `DELETE /api/v1/documents/{id}`: a person removes one document from the archive. A token of
//! the level `administer` that sees the whole archive may delete. The answer leaves this module as
//! a `DeletionAnswer`, and no wire type leaves it.

use crate::archive_exchange::{ArchiveCondition, ArchiveExchange};
use crate::archive_identifiers::DocumentIdentifier;

/// What the archive answered to the deletion of one document.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DeletionAnswer {
    /// 204.
    Deleted,
    /// 404: no document has the identifier, so what the person asked for holds already.
    AlreadyGone,
    /// 409: the archive is still ingesting the document. It can be deleted once that has ended.
    StillIngesting,
    /// 403 with a problem document: the token's level is below `administer`, or the token sees
    /// only a part of the archive.
    NotPermitted,
    /// 405, or 403 without a problem document: the archive is older than deletion.
    NotOffered,
}

pub fn delete_document(
    exchange: &ArchiveExchange,
    document: &DocumentIdentifier,
) -> Result<DeletionAnswer, ArchiveCondition> {
    let response = match exchange.delete(&format!("/api/v1/documents/{}", document.as_str())) {
        Ok(response) => response,
        Err(ArchiveCondition::CredentialInsufficient) => return Ok(DeletionAnswer::NotPermitted),
        Err(ArchiveCondition::RouteUnknown) => return Ok(DeletionAnswer::NotOffered),
        Err(condition) => return Err(condition),
    };
    match response.status() {
        204 => Ok(DeletionAnswer::Deleted),
        404 => Ok(DeletionAnswer::AlreadyGone),
        405 => Ok(DeletionAnswer::NotOffered),
        409 => Ok(DeletionAnswer::StillIngesting),
        _ => Err(response.protocol_violation()),
    }
}

#[cfg(test)]
mod tests {
    use std::thread;

    use super::*;
    use crate::archive_address::ArchiveAddress;
    use crate::archive_token::ArchiveToken;

    const DOCUMENT: &str = "1f2e3d4c-5b6a-4978-8695-a4b3c2d1e0f9";

    /// Answers one deletion with each status and content type in turn, and returns what each read as.
    fn answer_deletions(answers: Vec<(u16, Option<&'static str>)>) -> Vec<Result<DeletionAnswer, ArchiveCondition>> {
        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let address = ArchiveAddress::parse(&format!("http://{}", server.server_addr())).unwrap();
        let count = answers.len();
        let serving = thread::spawn(move || {
            for ((status, content_type), request) in answers.into_iter().zip(server.incoming_requests()) {
                assert_eq!(request.method(), &tiny_http::Method::Delete);
                assert_eq!(request.url(), format!("/api/v1/documents/{DOCUMENT}"));
                let authorization = request
                    .headers()
                    .iter()
                    .find(|header| header.field.equiv("Authorization"))
                    .map(|header| header.value.as_str().to_owned());
                assert_eq!(authorization.as_deref(), Some("Bearer sch_deletion_token"));
                let mut response = tiny_http::Response::from_string(match status {
                    204 => String::new(),
                    _ => format!(r#"{{"status":{status},"detail":"Answer {status}"}}"#),
                })
                .with_status_code(status);
                if let Some(content_type) = content_type {
                    response =
                        response.with_header(tiny_http::Header::from_bytes("Content-Type", content_type).unwrap());
                }
                request.respond(response).unwrap();
            }
        });
        let exchange = ArchiveExchange::new(&address, &ArchiveToken::new("sch_deletion_token".to_owned()));
        let document = DocumentIdentifier::parse(DOCUMENT).unwrap();
        let answers = (0..count).map(|_| delete_document(&exchange, &document)).collect();
        serving.join().unwrap();
        answers
    }

    #[test]
    fn each_answer_of_the_archive_reads_as_what_the_person_is_told() {
        const PROBLEM: Option<&str> = Some("application/problem+json");
        assert_eq!(
            answer_deletions(vec![
                (204, None),
                (404, PROBLEM),
                (409, PROBLEM),
                (403, PROBLEM),
                (403, Some("text/html")),
                (405, PROBLEM),
                (401, PROBLEM),
                (400, PROBLEM),
            ]),
            vec![
                Ok(DeletionAnswer::Deleted),
                Ok(DeletionAnswer::AlreadyGone),
                Ok(DeletionAnswer::StillIngesting),
                Ok(DeletionAnswer::NotPermitted),
                Ok(DeletionAnswer::NotOffered),
                Ok(DeletionAnswer::NotOffered),
                Err(ArchiveCondition::CredentialRefused),
                Err(ArchiveCondition::ProtocolViolation {
                    detail: "400: Answer 400".to_owned()
                }),
            ]
        );
    }
}
