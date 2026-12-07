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
export type InvitePreview = { id: number; name: string; owner: string; memberCount: number };
export type PipelineReport = {
  members: number;
  connection_rows: number;
  deleted_accounts_removed: number;
  duplicates_removed: number;
  names_cleaned: number;
  unique_people: number;
  shared_by_2_plus: number;
  enriched: number;
  not_enriched: number;
  stale_snapshots: number;
  google_contacts: number;
  google_matched: number;
  google_not_on_linkedin: number;
  relationships?: { strong: number; medium: number; weak: number };
};
export type UploadResult = { file: string; kind?: string; rows?: number; error?: string };

let memberId: number | null = null;
export const setMemberId = (id: number) => (memberId = id);

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (memberId !== null) headers.set('x-member-id', String(memberId));
  if (init.body && !(init.body instanceof FormData)) headers.set('content-type', 'application/json');
  const res = await fetch(`/api${path}`, { ...init, headers });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

export const api = {
  session: (name: string) => request<Member>('/session', { method: 'POST', body: JSON.stringify({ name }) }),
  groups: () => request<Group[]>('/groups'),
  createGroup: (name: string) => request<Group>('/groups', { method: 'POST', body: JSON.stringify({ name }) }),
  invite: (token: string) => request<InvitePreview>(`/invites/${token}`),
  join: (token: string) => request<Group>(`/invites/${token}/join`, { method: 'POST' }),
  uploads: () => request<UploadSummary[]>('/uploads'),
  pipeline: () => request<PipelineReport>('/pipeline'),
  upload: (files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    return request<{ results: UploadResult[]; uploads: UploadSummary[]; report: PipelineReport | null }>('/uploads', { method: 'POST', body: form });
  },
};
