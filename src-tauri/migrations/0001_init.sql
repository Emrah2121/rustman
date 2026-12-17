-- Rustman initial schema.
-- Timestamps are Unix epoch milliseconds. IDs are UUID strings, except history
-- which uses an integer key for cheap, ordered paging.

CREATE TABLE collections (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL
);

CREATE TABLE folders (
    id            TEXT PRIMARY KEY NOT NULL,
    collection_id TEXT NOT NULL REFERENCES collections (id) ON DELETE CASCADE,
    parent_id     TEXT REFERENCES folders (id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    created_at    INTEGER NOT NULL,
    updated_at    INTEGER NOT NULL
);
CREATE INDEX idx_folders_collection ON folders (collection_id);
CREATE INDEX idx_folders_parent ON folders (parent_id);

CREATE TABLE requests (
    id            TEXT PRIMARY KEY NOT NULL,
    collection_id TEXT NOT NULL REFERENCES collections (id) ON DELETE CASCADE,
    folder_id     TEXT REFERENCES folders (id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    method        TEXT NOT NULL,
    url           TEXT NOT NULL,
    -- JSON document: params, headers, auth, body, description.
    data          TEXT NOT NULL,
    created_at    INTEGER NOT NULL,
    updated_at    INTEGER NOT NULL
);
CREATE INDEX idx_requests_collection ON requests (collection_id);
CREATE INDEX idx_requests_folder ON requests (folder_id);

CREATE TABLE request_history (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    method       TEXT NOT NULL,
    url          TEXT NOT NULL,
    status       INTEGER,
    duration_ms  REAL,
    error        TEXT,
    -- JSON request spec with secrets removed.
    request      TEXT NOT NULL,
    created_at   INTEGER NOT NULL
);

CREATE TABLE application_settings (
    key   TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
);
