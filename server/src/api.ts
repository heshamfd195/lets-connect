import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { parseExportFile } from './parse.ts';
import { lastReport, runPipeline } from './pipeline.ts';
import {
  createGroup,
  findOrCreateMember,
  getGroupByToken,
  getMember,
  joinGroup,
  listGroups,
  listUploads,
  saveUpload,
} from './store.ts';
import type { Member } from './store.ts';

const PORT = Number(process.env.API_PORT ?? 8787);
const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 10 } });

app.use(express.json());

// No auth yet (see SPEC.md): the web app sends the signed-in member's id in a header.
function currentMember(req: Request): Member {
  const id = Number(req.header('x-member-id'));
  const member = Number.isInteger(id) ? getMember(id) : undefined;
  if (!member) throw Object.assign(new Error('Not signed in'), { status: 401 });
  return member;
}

app.post('/api/session', (req, res) => {
  res.json(findOrCreateMember(String(req.body?.name ?? '')));
});

app.get('/api/groups', (req, res) => {
  res.json(listGroups(currentMember(req).id));
});

app.post('/api/groups', (req, res) => {
  res.status(201).json(createGroup(currentMember(req).id, String(req.body?.name ?? '')));
});

app.get('/api/invites/:token', (req, res) => {
  const group = getGroupByToken(req.params.token);
  if (!group) return void res.status(404).json({ error: 'Invite link is not valid' });
  res.json({ id: group.id, name: group.name, owner: group.owner, memberCount: group.members.length });
});

app.post('/api/invites/:token/join', (req, res) => {
  res.json(joinGroup(req.params.token, currentMember(req).id));
});

app.get('/api/uploads', (req, res) => {
  res.json(listUploads(currentMember(req).id));
});

app.post('/api/uploads', upload.array('files'), (req, res) => {
  const member = currentMember(req);
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (files.length === 0) return void res.status(400).json({ error: 'No files received' });

  const results = files.map((file) => {
    try {
      const { kind, rows } = parseExportFile(file.buffer.toString('utf8'));
      saveUpload(member.id, file.originalname, kind, rows);
      return { file: file.originalname, kind, rows: rows.length };
    } catch (err) {
      return { file: file.originalname, error: (err as Error).message };
    }
  });
  // Re-run the cleaning pipeline so the pooled network is always up to date (takes well under a second).
  const report = results.some((r) => !('error' in r)) ? runPipeline() : lastReport();
  res.json({ results, uploads: listUploads(member.id), report });
});

app.get('/api/pipeline', (_req, res) => {
  res.json(lastReport() ?? runPipeline());
});

app.post('/api/pipeline/run', (_req, res) => {
  res.json(runPipeline());
});

app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  res.status(err.status ?? 400).json({ error: err.message });
});

app.listen(PORT, () => console.log(`Let's Connect API on http://localhost:${PORT}`));
