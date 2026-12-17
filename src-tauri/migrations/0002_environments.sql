-- Environments: named sets of variables used as {{name}} in requests.
-- `variables` is a JSON array of {id, key, value, enabled, secret}.
-- Values of secret variables are kept in the OS credential store, never here.
CREATE TABLE environments (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL,
    variables   TEXT NOT NULL DEFAULT '[]',
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL
);
