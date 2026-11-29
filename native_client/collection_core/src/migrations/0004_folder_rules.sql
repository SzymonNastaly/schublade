CREATE TABLE folder_rules (
    folder_identifier INTEGER PRIMARY KEY REFERENCES watched_folders ON DELETE CASCADE,
    modified_since INTEGER,
    maximum_pages INTEGER CHECK (maximum_pages IS NULL OR maximum_pages > 0)
);

CREATE TABLE folder_excluded_directories (
    folder_identifier INTEGER NOT NULL REFERENCES watched_folders ON DELETE CASCADE,
    directory_key TEXT NOT NULL CHECK (directory_key <> ''),
    PRIMARY KEY (folder_identifier, directory_key)
) WITHOUT ROWID;
