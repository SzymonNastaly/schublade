CREATE TABLE submission_pause (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    paused_at INTEGER NOT NULL
);
