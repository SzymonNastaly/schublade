//! `GET /api/v1/authorization`: what the token may do in which archive. A client reads it before
//! it stores anything, the collector to learn whether the token may ingest and the local copy to
//! learn which journal and which scope it mirrors.

use crate::archive_exchange::{ArchiveCondition, ArchiveExchange};

/// The SHA-256 of `[null,null,null,null]`, which the server computes for a token with no scope lists.
pub const UNRESTRICTED_SCOPE_DIGEST: &str = "6cd8cec706fa11110d83fb46f97df1f9be43b4c570f3390e7c7f6a5173f595e6";

/// The levels of a token in the server's order. Each grants every permission of those before it:
/// a token of the level `Ingest` only adds documents, and one of the level `Read` also reads the
/// archive.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum PermissionLevel {
    Ingest,
    Read,
    Modify,
    Administer,
}

impl PermissionLevel {
    /// The level as the server writes it.
    pub fn parse(name: &str) -> Option<PermissionLevel> {
        Some(match name {
            "read" => PermissionLevel::Read,
            "ingest" => PermissionLevel::Ingest,
            "modify" => PermissionLevel::Modify,
            "administer" => PermissionLevel::Administer,
            _ => return None,
        })
    }

    pub fn name(self) -> &'static str {
        match self {
            PermissionLevel::Read => "read",
            PermissionLevel::Ingest => "ingest",
            PermissionLevel::Modify => "modify",
            PermissionLevel::Administer => "administer",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ArchiveAuthorization {
    /// Names the change journal of the archive's database. Another one means another journal.
    pub journal_identifier: String,
    /// The description a member gave the token in Settings.
    pub token_description: String,
    pub permission_level: PermissionLevel,
    /// Whether the token sees only a part of the archive.
    pub restricted: bool,
    /// Names what the token may see. Two tokens with one digest see the same records.
    pub scope_digest: String,
    pub releases: ArchiveReleases,
}

/// What the archive knows of its own release and of the newest one. An archive older than the
/// release check answers neither, which reads as both absent.
#[derive(Clone, Debug, Default, PartialEq, Eq, serde::Deserialize)]
pub struct ArchiveReleases {
    /// The `archive-<n>` the archive runs, absent for a build that is no release, such as a commit
    /// on `main`.
    #[serde(default, rename = "running_release")]
    pub running: Option<u32>,
    /// The newest release schublade.org listed at the archive's last daily check, absent while
    /// the check is off or has received no list.
    #[serde(default, rename = "newest_release")]
    pub newest: Option<PublishedRelease>,
}

#[derive(Clone, Debug, PartialEq, Eq, serde::Deserialize)]
pub struct PublishedRelease {
    pub number: u32,
    /// RFC 3339, in whole seconds.
    pub published_at: String,
    /// What changed since the release before it.
    pub changes_url: String,
}

impl ArchiveReleases {
    /// The newest release while it is newer than the one the archive runs. An archive that runs no
    /// release is never offered one, since its commit may hold a release published after it.
    pub fn available(&self) -> Option<&PublishedRelease> {
        let running = self.running?;
        self.newest.as_ref().filter(|newest| newest.number > running)
    }
}

#[derive(serde::Deserialize)]
struct AuthorizationAnswer {
    journal_identifier: String,
    token: TokenAnswer,
    #[serde(flatten)]
    releases: ArchiveReleases,
}

#[derive(serde::Deserialize)]
struct TokenAnswer {
    description: String,
    permission_level: String,
    restricted: bool,
    scope_digest: String,
}

pub fn read_authorization(exchange: &ArchiveExchange) -> Result<ArchiveAuthorization, ArchiveCondition> {
    let response = exchange.get("/api/v1/authorization")?;
    if response.status() != 200 {
        return Err(response.protocol_violation());
    }
    parse_authorization(response.body()).ok_or_else(|| response.protocol_violation())
}

fn parse_authorization(body: &str) -> Option<ArchiveAuthorization> {
    let answer: AuthorizationAnswer = serde_json::from_str(body).ok()?;
    Some(ArchiveAuthorization {
        journal_identifier: answer.journal_identifier,
        token_description: answer.token.description,
        permission_level: PermissionLevel::parse(&answer.token.permission_level)?,
        restricted: answer.token.restricted,
        scope_digest: answer.token.scope_digest,
        releases: answer.releases,
    })
}

#[cfg(test)]
mod tests {
    use sha2::{Digest, Sha256};

    use super::*;

    #[test]
    fn the_unrestricted_scope_digest_equals_the_sha256_of_four_absent_lists() {
        let digest: String = Sha256::digest(b"[null,null,null,null]")
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect();
        assert_eq!(digest, UNRESTRICTED_SCOPE_DIGEST);
    }

    #[test]
    fn an_archive_older_than_the_release_check_answers_no_releases() {
        let authorization = parse_authorization(
            r#"{"journal_identifier":"fc26a0aaf01faa9625397c1e4322b36c","token":{"description":"MacBook of Jonas","permission_level":"read","restricted":false,"scope_digest":"6cd8cec706fa11110d83fb46f97df1f9be43b4c570f3390e7c7f6a5173f595e6"}}"#,
        );

        assert_eq!(
            authorization.map(|authorization| authorization.releases),
            Some(ArchiveReleases::default())
        );
    }

    #[test]
    fn only_a_release_older_than_the_newest_is_offered_it() {
        let newest = PublishedRelease {
            number: 5,
            published_at: "2026-12-03T10:15:00Z".to_owned(),
            changes_url: "https://github.com/SzymonNastaly/schublade/compare/archive-4...archive-5".to_owned(),
        };
        let offered = |running: Option<u32>| {
            ArchiveReleases {
                running,
                newest: Some(newest.clone()),
            }
            .available()
            .map(|release| release.number)
        };

        assert_eq!(
            [offered(Some(4)), offered(Some(5)), offered(Some(6)), offered(None)],
            [Some(5), None, None, None]
        );
    }
}
