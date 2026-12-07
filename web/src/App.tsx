import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, setMemberId } from './api.ts';
import type { Group, InvitePreview, Member, PipelineReport, UploadResult, UploadSummary } from './api.ts';

const DEFAULT_NAME = 'Lerato Mokoena';
const NAME_KEY = 'lets-connect:name';

const KIND_LABELS: Record<string, string> = {
  connections: 'Connections',
  messages: 'Messages',
  profile: 'Profile',
  positions: 'Positions',
  google_contacts: 'Google Contacts',
};

const inviteLink = (token: string) => `${window.location.origin}/join/${token}`;
const joinTokenFromPath = () => window.location.pathname.match(/^\/join\/([\w-]+)/)?.[1] ?? null;

export default function App() {
  const [me, setMe] = useState<Member | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [uploads, setUploads] = useState<UploadSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [report, setReport] = useState<PipelineReport | null>(null);
  const [joinToken, setJoinToken] = useState(joinTokenFromPath);

  // Pre-logged-in (no auth yet): the name is remembered locally and looked up or created on the server.
  const signIn = useCallback(async (name: string) => {
    try {
      const member = await api.session(name);
      setMemberId(member.id);
      localStorage.setItem(NAME_KEY, member.name);
      setMe(member);
      const [g, u, r] = await Promise.all([api.groups(), api.uploads(), api.pipeline()]);
      setGroups(g);
      setUploads(u);
      setReport(r);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  // On the invite page the invitee signs up there, so don't sign in the default user underneath.
  useEffect(() => {
    if (!joinToken) void signIn(localStorage.getItem(NAME_KEY) ?? DEFAULT_NAME);
  }, [signIn, joinToken]);

  const refreshGroups = async () => setGroups(await api.groups());

  if (joinToken) {
    return (
      <InvitePage
        token={joinToken}
        onFinished={(member, groupName) => {
          window.history.replaceState(null, '', '/');
          setNotice(`Welcome, ${member.name}. You joined “${groupName}”.`);
          setJoinToken(null);
        }}
      />
    );
  }

  if (!me) return <div className="loading">{error ?? 'Loading…'}</div>;

  return (
    <div className="page">
      <Header me={me} onSwitch={signIn} />
      {error && <div className="banner error">{error}</div>}
      {notice && <div className="banner">{notice}</div>}
      <main className="grid">
        <CreateGroupCard onCreated={refreshGroups} />
        <InviteCard groups={groups} />
        <UploadCard
          uploads={uploads}
          onUploaded={(u, r) => (setUploads(u), r && setReport(r), void refreshGroups())}
        />
      </main>
      {report && <QualityCard report={report} />}
      <GroupsSection groups={groups} me={me} />
    </div>
  );
}

function Header({ me, onSwitch }: { me: Member; onSwitch: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(me.name);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) onSwitch(name);
    setEditing(false);
  };

  return (
    <header className="header">
      <div>
        <h1>Let's Connect</h1>
        <p className="muted">Pool your group's networks and find the right person, through someone you trust.</p>
      </div>
      {editing ? (
        <form className="switch" onSubmit={submit}>
          <input
            autoFocus
            value={name}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
          />
          <button type="submit">Switch</button>
        </form>
      ) : (
        <div className="me">
          <span className="avatar">{initials(me.name)}</span>
          <div>
            <div className="muted small">Signed in as</div>
            <strong>{me.name}</strong>
          </div>
          <button className="link" onClick={() => (setName(me.name), setEditing(true))}>
            Switch
          </button>
        </div>
      )}
    </header>
  );
}

// The four people in the data pack, offered as one-click fills on the mock sign-up.
const DEMO_PEOPLE = ['Lerato Mokoena', 'Jonas Weber', 'Priya Nair', 'Tom Okafor'];
const INVITE_STEPS = ['Your details', 'Add your data', 'Join'];

/** What someone sees when they open an invite link: a mock sign-up, data upload, then join. */
function InvitePage({ token, onFinished }: { token: string; onFinished: (m: Member, groupName: string) => void }) {
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [member, setMember] = useState<Member | null>(null);
  const [uploads, setUploads] = useState<UploadSummary[]>([]);

  useEffect(() => {
    api.invite(token).then(setInvite, (err) => setError((err as Error).message));
  }, [token]);

  const saveDetails = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const m = await api.session(name);
      setMemberId(m.id);
      localStorage.setItem(NAME_KEY, m.name);
      setMember(m);
      setUploads(await api.uploads());
      setError(null);
      setStep(1);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const join = async () => {
    try {
      await api.join(token);
      onFinished(member!, invite!.name);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!invite) {
    return (
      <div className="invite-page">
        <div className="card">
          <h2>{error ? 'This invite link is not valid' : 'Loading invite…'}</h2>
          {error && (
            <a href="/" className="small">
              Go to the dashboard
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="invite-page">
      <div className="invite-head">
        <span className="muted small">Let's Connect · Invitation</span>
        <h1>Join {invite.name}</h1>
        <p className="muted">
          <strong>{invite.owner}</strong> invited you. {invite.memberCount}{' '}
          {invite.memberCount === 1 ? 'member has' : 'members have'} already pooled their networks.
        </p>
        <code className="link-box">{inviteLink(token)}</code>
      </div>

      <ol className="stepper">
        {INVITE_STEPS.map((label, i) => (
          <li key={label} className={i === step ? 'active' : i < step ? 'done' : ''}>
            <span>{i < step ? '✓' : i + 1}</span> {label}
          </li>
        ))}
      </ol>

      {error && <div className="banner error">{error}</div>}

      <section className="card">
        {step === 0 && (
          <form onSubmit={saveDetails} className="stack">
            <h2>Your details</h2>
            <label className="field">
              Full name
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tom Okafor" />
            </label>
            <div className="small muted">Demo: sign up as one of the group</div>
            <div className="chips">
              {DEMO_PEOPLE.map((p) => (
                <button type="button" key={p} className="pill" onClick={() => setName(p)}>
                  {p}
                </button>
              ))}
            </div>
            <p className="small muted">No password in this demo. Your name identifies you.</p>
            <button type="submit" disabled={!name.trim()}>
              Continue
            </button>
          </form>
        )}

        {step === 1 && member && (
          <div className="stack">
            <h2>Add your data</h2>
            <p className="muted">
              Upload your LinkedIn export CSVs and, if you have them, your Google Contacts. You can also do this later.
            </p>
            <UploadBox onUploaded={setUploads} />
            <UploadChips uploads={uploads} />
            <div className="row end">
              <button type="button" className="secondary" onClick={() => setStep(0)}>
                Back
              </button>
              <button type="button" onClick={() => setStep(2)}>
                {uploads.length ? 'Continue' : 'Skip for now'}
              </button>
            </div>
          </div>
        )}

        {step === 2 && member && (
          <div className="stack">
            <h2>Join {invite.name}</h2>
            <dl className="summary">
              <dt>You</dt>
              <dd>{member.name}</dd>
              <dt>Your data</dt>
              <dd>
                <UploadChips uploads={uploads} />
              </dd>
            </dl>
            <div className="privacy">
              <strong>What the group will see</strong>
              <ul>
                <li>✓ Your contacts' public profiles (name, role, company, location)</li>
                <li>✓ That you know them, and how well (strong / medium / weak)</li>
                <li>✗ Never your messages, notes, emails or phone numbers</li>
              </ul>
            </div>
            <div className="row end">
              <button type="button" className="secondary" onClick={() => setStep(1)}>
                Back
              </button>
              <button type="button" onClick={join}>
                Join group
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function CreateGroupCard({ onCreated }: { onCreated: () => Promise<void> }) {
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const group = await api.createGroup(name);
      setName('');
      setMessage(`Created “${group.name}”. Invite people next.`);
      await onCreated();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  return (
    <section className="card">
      <div className="step">1</div>
      <h2>Create a group</h2>
      <p className="muted">A private, invite-only circle that pools its members' networks.</p>
      <form onSubmit={submit} className="row">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Berlin Circle" />
        <button type="submit" disabled={!name.trim()}>
          Create
        </button>
      </form>
      {message && <p className="small">{message}</p>}
    </section>
  );
}

function InviteCard({ groups }: { groups: Group[] }) {
  const [groupId, setGroupId] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const group = groups.find((g) => g.id === groupId) ?? groups[groups.length - 1];

  const copy = async () => {
    if (!group) return;
    await navigator.clipboard.writeText(inviteLink(group.invite_token));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section className="card">
      <div className="step">2</div>
      <h2>Invite people</h2>
      <p className="muted">Share the link. Anyone who opens it can join and add their network.</p>
      {group ? (
        <>
          {groups.length > 1 && (
            <select value={group.id} onChange={(e) => setGroupId(Number(e.target.value))}>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
          <div className="row">
            <input readOnly value={inviteLink(group.invite_token)} onFocus={(e) => e.target.select()} />
            <button onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
          </div>
          <p className="small muted">
            {group.members.length} {group.members.length === 1 ? 'member' : 'members'} in {group.name} ·{' '}
            <a href={inviteLink(group.invite_token)}>Preview invite page</a>
          </p>
        </>
      ) : (
        <p className="empty">Create a group first to get an invite link.</p>
      )}
    </section>
  );
}

function UploadCard({
  uploads,
  onUploaded,
}: {
  uploads: UploadSummary[];
  onUploaded: (u: UploadSummary[], r: PipelineReport | null) => void;
}) {
  return (
    <section className="card">
      <div className="step">3</div>
      <h2>Add your data</h2>
      <p className="muted">
        Your LinkedIn export CSVs (Connections, messages, Profile, Positions) and Google Contacts. File types are detected
        automatically.
      </p>
      <UploadBox onUploaded={onUploaded} />
      <UploadChips uploads={uploads} />
    </section>
  );
}

/** Drop zone + file picker. Shared by the dashboard and the invite page. */
function UploadBox({ onUploaded }: { onUploaded: (u: UploadSummary[], r: PipelineReport | null) => void }) {
  const [results, setResults] = useState<UploadResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const send = async (files: File[]) => {
    if (files.length === 0) return;
    setBusy(true);
    try {
      const res = await api.upload(files);
      setResults(res.results);
      onUploaded(res.uploads, res.report);
    } catch (err) {
      setResults([{ file: 'Upload', error: (err as Error).message }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <label
        className={`drop ${dragging ? 'over' : ''}`}
        onDragOver={(e) => (e.preventDefault(), setDragging(true))}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => (e.preventDefault(), setDragging(false), void send([...e.dataTransfer.files]))}
      >
        <input type="file" multiple accept=".csv" hidden onChange={(e) => void send([...(e.target.files ?? [])])} />
        {busy ? 'Uploading…' : 'Drop CSV files here or click to choose'}
      </label>
      {results.length > 0 && (
        <ul className="results">
          {results.map((r) => (
            <li key={r.file} className={r.error ? 'bad' : 'good'}>
              {r.file}: {r.error ?? `${KIND_LABELS[r.kind!] ?? r.kind}, ${r.rows} rows`}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function UploadChips({ uploads }: { uploads: UploadSummary[] }) {
  return (
    <div className="chips">
      {uploads.length === 0 ? (
        <span className="empty">No data yet</span>
      ) : (
        uploads.map((u) => (
          <span key={u.kind} className="chip" title={u.file_name}>
            {KIND_LABELS[u.kind] ?? u.kind} · {u.row_count}
          </span>
        ))
      )}
    </div>
  );
}

/** What the cleaning pipeline did to everyone's uploads (phase 2). */
function QualityCard({ report: r }: { report: PipelineReport }) {
  const stats: Array<[string, number, string]> = [
    ['People', r.unique_people, `from ${r.connection_rows} connection rows across ${r.members} members`],
    ['Known by 2+ members', r.shared_by_2_plus, 'shared contacts, merged into one record each'],
    ['Enriched', r.enriched, `${r.not_enriched} without an enrichment profile`],
    ['Job info updated', r.stale_snapshots, 'connection snapshot was out of date'],
    ['Google Contacts matched', r.google_matched, `${r.google_not_on_linkedin} not on LinkedIn`],
  ];
  if (r.relationships)
    stats.push([
      'Strong relationships',
      r.relationships.strong,
      `${r.relationships.medium} medium, ${r.relationships.weak} weak (connected only or light contact)`,
    ]);
  return (
    <section className="card quality">
      <h2>Clean network</h2>
      <p className="muted small">
        Removed {r.duplicates_removed} duplicate rows and {r.deleted_accounts_removed} deleted accounts; tidied{' '}
        {r.names_cleaned} names (capitals, emojis, titles).
      </p>
      <div className="stats">
        {stats.map(([label, value, hint]) => (
          <div key={label} className="stat">
            <strong>{value}</strong>
            <span>{label}</span>
            <small className="muted">{hint}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

function GroupsSection({ groups, me }: { groups: Group[]; me: Member }) {
  if (groups.length === 0) return null;
  return (
    <section className="groups">
      <h2>Your groups</h2>
      {groups.map((g) => (
        <div key={g.id} className="card group">
          <div className="group-head">
            <h3>{g.name}</h3>
            <span className="muted small">Owner: {g.owner}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>Member</th>
                <th>Data shared</th>
              </tr>
            </thead>
            <tbody>
              {g.members.map((m) => (
                <tr key={m.id}>
                  <td>
                    {m.name}
                    {m.id === me.id && <span className="muted"> (you)</span>}
                  </td>
                  <td>
                    {m.uploads.length === 0 ? (
                      <span className="empty">Nothing yet</span>
                    ) : (
                      m.uploads.map((u) => (
                        <span key={u.kind} className="chip">
                          {KIND_LABELS[u.kind] ?? u.kind} · {u.row_count}
                        </span>
                      ))
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}

function initials(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}
