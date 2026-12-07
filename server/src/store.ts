import { randomBytes } from 'node:crypto';
import { db } from './db.ts';
import type { UploadKind } from './parse.ts';

// Data access shared by the HTTP API and the MCP server.

export type Member = { id: number; name: string };
export type UploadSummary = { kind: string; file_name: string; row_count: number; uploaded_at: string };
export type Group = {
  id: number;
  name: string;
  owner: string;
  invite_token: string;
  created_at: string;
  members: Array<Member & { uploads: UploadSummary[] }>;
};

export function findOrCreateMember(name: string): Member {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (!trimmed) throw new Error('Name is required');
  db.prepare('INSERT OR IGNORE INTO members (name) VALUES (?)').run(trimmed);
  return db.prepare('SELECT id, name FROM members WHERE name = ?').get(trimmed) as Member;
}

export function getMember(id: number): Member | undefined {
  return db.prepare('SELECT id, name FROM members WHERE id = ?').get(id) as Member | undefined;
}

export function listMembers(): Array<Member & { uploads: UploadSummary[] }> {
  const members = db.prepare('SELECT id, name FROM members ORDER BY name').all() as Member[];
  return members.map((m) => ({ ...m, uploads: listUploads(m.id) }));
}

export function listUploads(memberId: number): UploadSummary[] {
  return db
    .prepare('SELECT kind, file_name, row_count, uploaded_at FROM uploads WHERE member_id = ? ORDER BY kind')
    .all(memberId) as UploadSummary[];
}

export function createGroup(ownerId: number, name: string): Group {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Group name is required');
  const token = randomBytes(9).toString('base64url');
  const { lastInsertRowid } = db
    .prepare('INSERT INTO groups (name, owner_id, invite_token) VALUES (?, ?, ?)')
    .run(trimmed, ownerId, token);
  db.prepare('INSERT INTO group_members (group_id, member_id) VALUES (?, ?)').run(lastInsertRowid, ownerId);
  return getGroup(Number(lastInsertRowid))!;
}

export function getGroup(id: number): Group | undefined {
  const row = db
    .prepare(
      `SELECT g.id, g.name, g.invite_token, g.created_at, m.name AS owner
       FROM groups g JOIN members m ON m.id = g.owner_id WHERE g.id = ?`,
    )
    .get(id) as Omit<Group, 'members'> | undefined;
  if (!row) return undefined;
  const members = db
    .prepare(
      `SELECT m.id, m.name FROM group_members gm JOIN members m ON m.id = gm.member_id
       WHERE gm.group_id = ? ORDER BY gm.joined_at`,
    )
    .all(id) as Member[];
  return { ...row, members: members.map((m) => ({ ...m, uploads: listUploads(m.id) })) };
}

export function getGroupByToken(token: string): Group | undefined {
  const row = db.prepare('SELECT id FROM groups WHERE invite_token = ?').get(token) as { id: number } | undefined;
  return row ? getGroup(row.id) : undefined;
}

export function listGroups(memberId?: number): Group[] {
  const rows = (
    memberId === undefined
      ? db.prepare('SELECT id FROM groups ORDER BY created_at').all()
      : db
          .prepare(
            `SELECT g.id FROM groups g JOIN group_members gm ON gm.group_id = g.id
             WHERE gm.member_id = ? ORDER BY g.created_at`,
          )
          .all(memberId)
  ) as Array<{ id: number }>;
  return rows.map((r) => getGroup(r.id)!);
}

export function joinGroup(token: string, memberId: number): Group {
  const group = getGroupByToken(token);
  if (!group) throw new Error('Invite link is not valid');
  db.prepare('INSERT OR IGNORE INTO group_members (group_id, member_id) VALUES (?, ?)').run(group.id, memberId);
  return getGroup(group.id)!;
}

/** Store one parsed file for a member, replacing an earlier upload of the same kind. */
export function saveUpload(memberId: number, fileName: string, kind: UploadKind, rows: Record<string, string>[]) {
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM uploads WHERE member_id = ? AND kind = ?').run(memberId, kind);
    const { lastInsertRowid } = db
      .prepare('INSERT INTO uploads (member_id, file_name, kind, row_count) VALUES (?, ?, ?, ?)')
      .run(memberId, fileName, kind, rows.length);
    const insert = db.prepare('INSERT INTO raw_rows (upload_id, member_id, kind, data) VALUES (?, ?, ?, ?)');
    for (const row of rows) insert.run(lastInsertRowid, memberId, kind, JSON.stringify(row));
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
