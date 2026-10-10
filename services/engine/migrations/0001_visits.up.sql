-- Page visits for GET /stats/visits. Created by the migrator role; the runtime app role gets
-- SELECT/INSERT/UPDATE/DELETE automatically via default privileges (infra/postgres/init).
CREATE TABLE visits (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    path       TEXT        NOT NULL CHECK (char_length(path) BETWEEN 1 AND 200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX visits_created_at_idx ON visits (created_at);
CREATE INDEX visits_path_created_at_idx ON visits (path, created_at);
