import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

// One SQLite file shared by the HTTP API and the MCP server.
const DATA_DIR = process.env.LETS_CONNECT_DATA_DIR ?? path.resolve(import.meta.dirname, '../../.data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'lets-connect.db'));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS members (
    id          INTEGER PRIMARY KEY,
    name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS groups (
    id            INTEGER PRIMARY KEY,
    name          TEXT NOT NULL,
    owner_id      INTEGER NOT NULL REFERENCES members(id),
    invite_token  TEXT NOT NULL UNIQUE,
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS group_members (
    group_id   INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    joined_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (group_id, member_id)
  );

  -- One row per uploaded file. Re-uploading the same kind replaces the previous one.
  CREATE TABLE IF NOT EXISTS uploads (
    id           INTEGER PRIMARY KEY,
    member_id    INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    file_name    TEXT NOT NULL,
    kind         TEXT NOT NULL,
    row_count    INTEGER NOT NULL,
    uploaded_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  -- Parsed but not yet cleaned rows (the cleaning pipeline reads these in phase 2).
  CREATE TABLE IF NOT EXISTS raw_rows (
    id         INTEGER PRIMARY KEY,
    upload_id  INTEGER NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
    member_id  INTEGER NOT NULL,
    kind       TEXT NOT NULL,
    data       TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS raw_rows_member_kind ON raw_rows(member_id, kind);
`);
