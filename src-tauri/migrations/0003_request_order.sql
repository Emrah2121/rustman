-- Manual ordering of requests within their folder (or collection root).
-- Existing requests keep the order in which they were created.
ALTER TABLE requests ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

UPDATE requests SET sort_order = (
    SELECT COUNT(*) FROM requests AS r
    WHERE r.collection_id = requests.collection_id
      AND r.folder_id IS requests.folder_id
      AND (r.created_at < requests.created_at
           OR (r.created_at = requests.created_at AND r.id < requests.id))
);
