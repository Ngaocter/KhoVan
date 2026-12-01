ALTER TABLE dbo.users
    ADD COLUMN IF NOT EXISTS tokenversion integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS dbo.passwordresettokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    userid uuid NOT NULL REFERENCES dbo.users(id),
    tokenhash bytea NOT NULL UNIQUE CHECK (octet_length(tokenhash) = 32),
    createdat timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expiresat timestamptz NOT NULL,
    usedat timestamptz,
    CHECK (expiresat > createdat)
);

CREATE INDEX IF NOT EXISTS ix_passwordresettokens_user_used_expires
    ON dbo.passwordresettokens(userid, usedat, expiresat);
