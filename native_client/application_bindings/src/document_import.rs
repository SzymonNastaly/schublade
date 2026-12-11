//! Local review of PDFs and the PDF attachments of selected messages. No mailbox, message
//! headers, or body enter the submission. A reviewed document owns the exact bytes it will send.

use std::sync::Arc;

use archive_access::{
    ArchiveAddress, ArchiveCondition, ArchiveExchange, CredentialStore, DerivedRepresentations, MAXIMUM_DOCUMENT_BYTES,
    SubmissionRoute, send_document,
};
use collection_core::candidate_classification::is_portable_document;
use collection_core::file_system_observation::content_digest_of;
use mail_parser::{MessageParser, MimeHeaders};

use crate::{
    ApplicationCore, ArchiveConnection, DocumentMediaType, DocumentReader, DocumentSubmissionAnswer,
    read_document_submission_answer,
};

#[derive(uniffi::Record, Clone, PartialEq, Eq)]
pub struct ImportDocument {
    /// A display name, never a path to write.
    pub name: String,
    pub original: Vec<u8>,
}

/// A PDF on its own or a saved Internet message. Never treat a misnamed PDF as an email.
/// The caller bounds the entire selection before reading it.
#[uniffi::export]
pub fn read_import_documents(name: String, data: Vec<u8>) -> Vec<ImportDocument> {
    if data.len() as u64 > MAXIMUM_DOCUMENT_BYTES {
        return Vec::new();
    }
    if is_portable_document(&data) {
        return vec![ImportDocument { name, original: data }];
    }
    if !name.to_ascii_lowercase().ends_with(".eml") {
        return Vec::new();
    }
    let Some(message) = MessageParser::default().parse(&data) else {
        return Vec::new();
    };
    message
        .attachments()
        .filter(|part| part.is_binary() && !part.is_encoding_problem && is_portable_document(part.contents()))
        .take(21)
        .enumerate()
        .map(|(index, part)| {
            let name = part
                .attachment_name()
                .and_then(|value| value.rsplit(['/', '\\']).next())
                .map(str::trim)
                .filter(|value| !value.is_empty() && !value.contains(char::is_control))
                .map_or_else(|| format!("Attachment {}.pdf", index + 1), str::to_owned);
            ImportDocument {
                name,
                original: part.contents().to_vec(),
            }
        })
        .collect()
}

#[uniffi::export]
impl ApplicationCore {
    /// A person explicitly chose this document. Use the archive shown at review, never a newly
    /// connected one, and read its text and thumbnail only after confirmation.
    pub async fn import_document(
        self: Arc<Self>,
        archive_origin: String,
        original: Vec<u8>,
        reader: Arc<dyn DocumentReader>,
    ) -> DocumentSubmissionAnswer {
        let Ok(status) = self.library_announcements.status_after(None).await else {
            return DocumentSubmissionAnswer::ArchiveUnavailable;
        };
        let ArchiveConnection::Configured {
            origin,
            restricted: false,
            ..
        } = status.archive
        else {
            return DocumentSubmissionAnswer::NotPermitted;
        };
        if origin != archive_origin {
            return DocumentSubmissionAnswer::NotPermitted;
        }
        blocking::unblock(move || {
            if !is_portable_document(&original) || original.len() as u64 > MAXIMUM_DOCUMENT_BYTES {
                return DocumentSubmissionAnswer::Rejected {
                    reason: "Choose a PDF of up to 25 MB.".to_owned(),
                };
            }
            let Ok(address) = ArchiveAddress::parse(&origin) else {
                return DocumentSubmissionAnswer::ArchiveUnavailable;
            };
            let Ok(Some(token)) = self.credentials.read(&address) else {
                return DocumentSubmissionAnswer::TokenRefused;
            };
            let reading = reader.read(original.clone(), DocumentMediaType::Pdf);
            let derived = DerivedRepresentations {
                page_texts: reading.page_texts,
                thumbnail: reading.thumbnail,
            };
            let answer = match send_document(
                &ArchiveExchange::new(&address, &token),
                SubmissionRoute::SubmittedDocuments,
                &content_digest_of(&original),
                &derived,
                &original,
            ) {
                Ok(response) => {
                    read_document_submission_answer(response.status(), None, response.body().as_bytes().to_vec())
                }
                Err(ArchiveCondition::CredentialRefused) => DocumentSubmissionAnswer::TokenRefused,
                Err(ArchiveCondition::CredentialInsufficient) => DocumentSubmissionAnswer::NotPermitted,
                Err(_) => DocumentSubmissionAnswer::ArchiveUnavailable,
            };
            if matches!(answer, DocumentSubmissionAnswer::Archived { .. }) {
                self.library.synchronize();
            }
            answer
        })
        .await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_pdf_part_of_the_message_reaches_review() {
        let message = concat!(
            "Subject: Private message\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=parts\r\n\r\n",
            "--parts\r\nContent-Type: text/plain\r\n\r\nPrivate note\r\n",
            "--parts\r\nContent-Type: application/pdf\r\nContent-Disposition: attachment; filename=photo.pdf\r\n",
            "Content-Transfer-Encoding: base64\r\n\r\n/9j/4A==\r\n",
            "--parts\r\nContent-Type: application/octet-stream\r\n",
            "Content-Disposition: attachment; filename=\"../Invoice.pdf\"\r\n",
            "Content-Transfer-Encoding: base64\r\n\r\nJVBERi0xLjc=\r\n--parts--\r\n"
        );
        let documents = read_import_documents("Receipt.EML".to_owned(), message.as_bytes().to_vec());
        assert_eq!(documents.len(), 1);
        assert_eq!(documents[0].name, "Invoice.pdf");
        assert_eq!(documents[0].original, b"%PDF-1.7");
    }
}
