'use client';
import { useEffect, useState, useRef } from 'react';
import {
  asPublic,
  blankTalk,
  phase,
  start,
  publishingProblem,
  states,
  talkDate,
  talkTime,
  talkFields,
  type Guest,
  type Session,
  type TalkInput,
} from '@/lib/talks';
import Talks from './Talks';
import s from './TalksPanel.module.css';
const endpoint = '/api/admin/talks';
const action = 'editor-button';
const primary = 'editor-button filled';
const reference = (t: Session) => ({ id: t.id, version: t.version });
async function api(data?: unknown, session?: string) {
  const res = await fetch(endpoint + (session ? '?session=' + encodeURIComponent(session) : ''), {
    cache: 'no-store',
    ...(data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {}),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body)
    throw new Error(
      body?.message ||
        (body?.error === 'IDEMPOTENCY_CONFLICT'
          ? 'This email is already on the list.'
          : res.status === 409
            ? 'The session changed in another window. Reopen it before saving.'
            : res.status === 422
              ? 'Unpublish the session and remove its registrations before deleting.'
              : res.status === 403 || res.status === 401
                ? 'Your owner session expired. Sign in again.'
                : 'This action could not be completed. Please try again.'),
    );
  return body;
}
function inputOf(t: Session) {
  const keys = Object.keys(blankTalk()) as (keyof TalkInput)[];
  return Object.fromEntries(keys.map((k) => [k, t[k]])) as TalkInput;
}
async function portrait(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw new Error('Choose a JPG, PNG or WebP under 8 MB.');
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 400;
    const width = Math.min(image.width, image.height),
      ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Try a different browser to prepare the photo.');
    ctx.drawImage(
      image,
      (image.width - width) / 2,
      (image.height - width) / 2,
      width,
      width,
      0,
      0,
      400,
      400,
    );
    return canvas.toDataURL('image/jpeg', 0.92);
  } finally {
    image.close();
  }
}
function share(t: Session, guest: Guest) {
  const join = t.meeting || 'https://www.egaile.com/expert-talks#session-' + t.id;
  return (
    'mailto:' +
    encodeURIComponent(guest.email) +
    '?subject=' +
    encodeURIComponent('EGAILE | ' + t.title) +
    '&body=' +
    encodeURIComponent(
      [
        'Hello ' + guest.name + ',',
        '',
        'Thank you for registering for ' + t.title + '.',
        talkDate(t) + ' · ' + talkTime(t),
        t.meeting
          ? 'Use this private link to join the session.'
          : 'Visit the Expert Talks page when the event starts.',
        join,
        '',
        'EGAILE',
      ].join('\r\n'),
    )
  );
}
function exportCsv(rows: Guest[]) {
  const cell = (x: string) =>
    '"' + (/^[=+@\-\t\r]/.test(x) ? "'" : '') + x.replaceAll('"', '""') + '"';
  const csv = [
    ['Name', 'Email', 'Company', 'Status', 'Added (UTC)'],
    ...rows.map((r) => [r.name, r.email, r.company, r.status, r.created]),
  ]
    .map((row) => row.map(cell).join(','))
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'EGAILE-registrations.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function mailStatus(g: Guest, t: Session) {
  if (!['Registered', 'Invited'].includes(g.status)) return 'No more emails scheduled';
  if (!t.published) return 'Emails paused while unpublished';
  if (g.mail?.issue) return g.mail.issue + ' · Check for pending emails';
  if (g.mail?.reminderSent === start(t))
    return 'Confirmation and reminder accepted by email provider';
  if (!g.mail?.confirmation)
    return phase(t, Date.now()) === 'Upcoming'
      ? 'Confirmation pending'
      : 'No automatic email recorded';
  if (g.mail.confirmation !== t.mailRevision) return 'Updated details pending';
  if (g.mail.reminder === start(t)) return 'Confirmation accepted · No separate reminder needed';
  if (start(t) <= Date.now()) return 'Confirmation accepted · No reminder recorded';
  return g.mail.due === start(t) - 900000
    ? 'Confirmation accepted · Reminder scheduled'
    : 'Confirmation accepted · Scheduling reminder';
}
type Props = { dirty: boolean; setDirty: (x: boolean) => void; signout: () => void };
export default function TalksPanel({ dirty, setDirty, signout }: Props) {
  const [email, setEmail] = useState(false),
    [checked, setChecked] = useState(''),
    [canCheck, setCanCheck] = useState(false);
  const [rows, setRows] = useState<Session[]>([]),
    [current, setCurrent] = useState<Session | null>(null);
  const [mode, setMode] = useState<'list' | 'edit' | 'guests'>('list'),
    [input, setInput] = useState<TalkInput>(blankTalk);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [error, setError] = useState('');
  const [photo, setPhoto] = useState<string>(),
    [list, setList] = useState<Guest[]>([]),
    [filter, setFilter] = useState('');
  const [preview, setPreview] = useState<Session>(),
    dialog = useRef<HTMLDialogElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const avatar = photo ?? current?.photo;
  const scroll = () => top.current?.scrollIntoView({ block: 'start' });
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Try again.');
      scroll();
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    const data = await api();
    setEmail(!!data.email);
    setChecked(data.checked || '');
    setCanCheck(!!data.canCheck);
    setRows(data.sessions);
  }
  useEffect(() => {
    void run(refresh);
  }, []);
  function changes() {
    return !dirty || confirm('Discard unsaved session changes?');
  }
  function reset() {
    setDirty(false);
    setNotice('');
    setError('');
    setPhoto(undefined);
    scroll();
  }
  function back() {
    if (!changes()) return;
    reset();
    setMode('list');
    setCurrent(null);
    void run(refresh);
  }
  function edit(t?: Session) {
    reset();
    setCurrent(t || null);
    setInput(t ? inputOf(t) : blankTalk());
    setMode('edit');
  }
  function patch(change: Partial<TalkInput>) {
    setDirty(true);
    setInput({ ...input, ...change });
    setError('');
    setNotice('');
  }
  function loadGuests(t: Session) {
    if (!changes()) return;
    void run(async () => {
      const data = await api(undefined, t.id);
      reset();
      setFilter('');
      setCurrent(t);
      setList(data.guests);
      setMode('guests');
    });
  }
  async function guestAction(data: unknown) {
    await api(data);
    setList((await api(undefined, current!.id)).guests);
  }
  function validate(publish: boolean) {
    const parsed = talkFields.safeParse(input);
    const issue = parsed.success
      ? publish
        ? publishingProblem(parsed.data)
        : ''
      : parsed.error.issues[0].message;
    if (issue) {
      setError(issue);
      setNotice('');
      scroll();
      return false;
    }
    return true;
  }
  function save(published: boolean) {
    if (!validate(published)) return;
    if (
      (published || current?.published) &&
      !confirm(
        published
          ? 'Publish these session details on the public website now?'
          : 'Remove this session from public view and keep the changes as a draft?',
      )
    )
      return;
    void run(async () => {
      const { session: updated } = await api({
        action: 'save',
        input,
        published,
        previous: current ? reference(current) : undefined,
        photo: photo?.split(',').at(-1),
      });
      setRows([updated, ...rows.filter((t) => t.id !== updated.id)]);
      setCurrent(updated);
      setInput(inputOf(updated));
      setPhoto(undefined);
      setDirty(false);
      setNotice(
        published
          ? 'Session published. Refresh the public page to see it.'
          : 'Draft saved privately.',
      );
      scroll();
    });
  }
  function remove(t: Session) {
    if (!confirm('Permanently delete this unpublished session and its portrait?')) return;
    void run(async () => {
      await api({ action: 'remove', previous: reference(t) });
      setRows(rows.filter((r) => r.id !== t.id));
      setNotice('Draft deleted.');
    });
  }
  function show() {
    if (!validate(true)) return;
    setPreview({
      ...input,
      id: current?.id || 'preview',
      published: true,
      updated: '',
      version: 1,
      photo: avatar || '',
    });
    dialog.current?.showModal();
  }
  function field(
    key: keyof TalkInput,
    label: string,
    max: number,
    type = 'text',
    placeholder = '',
  ) {
    const props = {
      value: String(input[key]),
      maxLength: max,
      placeholder,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        patch({ [key]: e.target.value }),
    };
    return (
      <label className="editor-field">
        <span>{label}</span>
        {type === 'area' ? <textarea rows={3} {...props} /> : <input type={type} {...props} />}
      </label>
    );
  }
  const filtered = list.filter((r) =>
    [r.email, r.name, r.company, r.status].join(' ').toLowerCase().includes(filter.toLowerCase()),
  );
  return (
    <div className={s.panel} ref={top}>
      <div className={s.bar}>
        {mode === 'list' ? (
          <>
            <button className={primary} disabled={busy} onClick={() => edit()}>
              + New session
            </button>
            <button className={action} disabled={busy} onClick={() => void run(refresh)}>
              Refresh
            </button>
          </>
        ) : (
          <button className={action} disabled={busy} onClick={back}>
            ← All sessions
          </button>
        )}
        {mode === 'edit' && (
          <>
            <span>
              {dirty ? 'Unsaved changes' : current?.published ? 'Published' : 'Private draft'}
            </span>
            <button disabled={busy} className={action} onClick={show}>
              Preview
            </button>
            <button className={action} disabled={busy} onClick={() => save(false)}>
              {current?.published ? 'Unpublish' : 'Save draft'}
            </button>
            <button className={primary} disabled={busy} onClick={() => save(true)}>
              {current?.published ? 'Update live session' : 'Publish session'}
            </button>
          </>
        )}
        {mode !== 'edit' && (
          <a className={s.link} href="/expert-talks" target="_blank" rel="noopener">
            View public page ↗
          </a>
        )}
        <button className={s.link} disabled={busy} onClick={signout}>
          Sign out
        </button>
        {busy && <span role="status">Working…</span>}
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </div>
      <fieldset disabled={busy} className={s.fields}>
        {mode === 'list' && (
          <>
            {canCheck && (
              <section className={s.card}>
                <h2>Registration emails</h2>
                <p>
                  {email
                    ? 'Automatic confirmations and 15-minute reminders are enabled for EGAILE bookings.'
                    : 'Sender setup pending. Use manual invitations until the production Resend key is connected.'}
                </p>
                <div className={s.row}>
                  <button
                    className={action}
                    onClick={() =>
                      void run(async () => {
                        await api({ action: 'checkQueue' });
                        setChecked('');
                        setNotice(
                          'Queue check requested. Refresh in a few seconds. No email is sent.',
                        );
                      })
                    }
                  >
                    Check queue
                  </button>
                  <p>
                    {checked
                      ? 'Queue verified ' +
                        new Date(checked).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) +
                        ' IST'
                      : 'This check tests scheduling without sending email.'}
                  </p>
                </div>
              </section>
            )}
            {!rows.length && !busy && !error && (
              <div className={s.empty}>
                <div className="eyebrow">EXPERT TALKS / 30 MINUTES</div>
                <h2>Plan your first session</h2>
                <p>
                  Start with a practical question. Add a speaker and a time, then preview the page
                  before you publish. You can also publish a recording of an earlier session.
                </p>
                <button className={primary} onClick={() => edit()}>
                  Create a session →
                </button>
              </div>
            )}
            {rows.map((t) => (
              <section key={t.id} className={s.card}>
                <div className={s.row}>
                  {t.photo && (
                    <img width="66" height="66" src={t.photo} alt={t.speaker} loading="lazy" />
                  )}
                  <div className={s.grow}>
                    <strong>
                      {t.published ? 'Published · ' + phase(t, Date.now()) : 'Draft'}
                      {t.closed ? ' · Registration closed' : ''}
                    </strong>
                    <h2>{t.title}</h2>
                    <p>{[t.speaker, talkDate(t), talkTime(t)].filter(Boolean).join(' · ')}</p>
                  </div>
                  <button className={action} onClick={() => edit(t)}>
                    Edit session
                  </button>
                  <button className={action} onClick={() => loadGuests(t)}>
                    Registrations
                  </button>
                  {!t.published && (
                    <button className={s.remove} onClick={() => remove(t)}>
                      Delete
                    </button>
                  )}
                </div>
              </section>
            ))}
            <p>
              All times use India Standard Time. Native seat reservations appear under
              Registrations. Private requests use the website’s enquiry channel.
            </p>
          </>
        )}
        {mode === 'edit' && (
          <>
            <section className={s.card}>
              <h2>Session details</h2>
              {field(
                'title',
                'Session title',
                104,
                'text',
                'What problem will the expert help solve?',
              )}
              <div className={s.two}>
                {field('date', 'Date (IST)', 10, 'date')}
                {field('time', 'Start time (IST)', 5, 'time')}
              </div>
              <p>
                30 minutes ·{' '}
                {talkTime(input) || '20-minute walkthrough and 10 minutes for questions'}
              </p>
              {field('description', 'What attendees will learn', 450, 'area')}
            </section>
            <section className={s.card}>
              <h2>Expert profile</h2>
              <div className={s.row}>
                {avatar && <img src={avatar} alt="Speaker portrait" width="88" height="88" />}
                <label className={s.file}>
                  Upload expert photo
                  <input
                    type="file"
                    accept="image/webp,image/jpeg,image/png"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file)
                        void run(async () => {
                          setPhoto(await portrait(file));
                          setDirty(true);
                        });
                    }}
                  />
                </label>
                {avatar && (
                  <button
                    className={s.remove}
                    onClick={() => {
                      setPhoto('');
                      setDirty(true);
                      setNotice('');
                    }}
                  >
                    Remove photo
                  </button>
                )}
              </div>
              <p>
                Choose a centred JPG, PNG or WebP up to 8 MB that you can publish. We crop it to a
                square. Initials appear if you leave it blank.
              </p>
              <div className={s.two}>
                {field('speaker', 'Expert name', 85)}
                {field('specialty', 'Area of expertise', 100)}
              </div>
              {field('bio', 'Short biography (optional)', 320, 'area')}
            </section>
            <section className={s.card}>
              <h2>Joining and registration</h2>
              <p>
                Leave the external registration page blank for EGAILE bookings.{' '}
                {email
                  ? 'We email the joining link on registration and a reminder 15 minutes before the talk. Changing the time or joining link sends updated details to registered guests.'
                  : 'Automatic email is not connected. Send invitations from the registration list.'}{' '}
                If you add a provider’s registration page, the provider handles emails.
              </p>
              {field(
                'hostRegistration',
                'External registration page (optional, public)',
                1000,
                'url',
                'https://…',
              )}
              {field(
                'meeting',
                'Private meeting link (owner only)',
                1000,
                'url',
                'Google Meet, Teams or Zoom',
              )}
              <p>
                Private links are shared with registered guests only. For an open broadcast, add a
                YouTube Live link below.
              </p>
              <label className={s.check}>
                <input
                  type="checkbox"
                  checked={input.closed}
                  onChange={(e) => patch({ closed: e.target.checked })}
                />
                Close registration
              </label>
              {current && (
                <button className={action} onClick={() => loadGuests(current)}>
                  Manage registrations
                </button>
              )}
            </section>
            <section className={s.card}>
              <h2>YouTube videos</h2>
              <p>
                Paste a YouTube link for any stage you want to show. Leave unused fields blank. Only
                use a recording you have permission to share.
              </p>
              {field('teaser', 'Preview video (before the talk)', 600, 'url', 'https://youtu.be/…')}
              {field(
                'stream',
                'Public YouTube Live link (during the talk)',
                600,
                'url',
                'https://www.youtube.com/live/…',
              )}
              {field(
                'replay',
                'Recording (after the talk)',
                600,
                'url',
                'https://www.youtube.com/watch?v=…',
              )}
              <label className={s.check}>
                <input
                  type="checkbox"
                  checked={input.replayPlanned}
                  onChange={(e) => patch({ replayPlanned: e.target.checked })}
                />
                Show “Recording coming soon” after the talk until a replay is available
              </label>
              <p>
                Past talks without a recording or a planned replay leave the public page
                automatically. Registration lists stay in admin.
              </p>
            </section>
          </>
        )}
        {mode === 'guests' && current && (
          <>
            <section className={s.card}>
              <div className={s.row}>
                <div className={s.grow}>
                  <h2>{current.title}</h2>
                  <p>
                    {talkDate(current)} · {talkTime(current)}
                  </p>
                </div>
                <button className={action} onClick={() => edit(current)}>
                  Edit session
                </button>
                <button className={action} disabled={!list.length} onClick={() => exportCsv(list)}>
                  Export CSV ↓
                </button>
              </div>
              <p>
                {list.filter((g) => g.status !== 'Cancelled').length} registered ·{' '}
                {list.filter((g) => g.status === 'Attended').length} attended ·{' '}
                {list.filter((g) => g.status === 'Cancelled').length} cancelled
              </p>
              {current.hostRegistration && (
                <p>
                  External sign-ups stay with your provider. Add them manually here to track
                  attendance.
                </p>
              )}
              <div className={s.row}>
                <button className={action} onClick={() => loadGuests(current)}>
                  Refresh registrations
                </button>
                {email &&
                  !current.hostRegistration &&
                  current.published &&
                  phase(current, Date.now()) === 'Upcoming' && (
                    <button
                      className={action}
                      disabled={!list.length}
                      onClick={() =>
                        void run(async () => {
                          await api({ action: 'retryMail', previous: reference(current) });
                          setNotice(
                            'Checking pending emails. Refresh registrations to see the latest status.',
                          );
                        })
                      }
                    >
                      Retry pending emails
                    </button>
                  )}
              </div>
              <details>
                <summary>Add a registration</summary>
                {email &&
                  !current.hostRegistration &&
                  current.published &&
                  phase(current, Date.now()) === 'Upcoming' && (
                    <p>
                      Adding a guest will send a confirmation. Only add people who requested a seat.
                    </p>
                  )}
                <form
                  className={s.add}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const entry = Object.fromEntries(new FormData(form));
                    void run(async () => {
                      await guestAction({
                        action: 'add',
                        entry: {
                          ...entry,
                          type: 'seat',
                          session: current.id,
                          version: current.version,
                          website: '',
                          privacy: true,
                        },
                      });
                      form.reset();
                      setFilter('');
                      setNotice('Registration added.');
                    });
                  }}
                >
                  {['Name', 'Email', 'Company'].map((k) => (
                    <label key={k}>
                      {k}
                      {k === 'Company' ? ' (optional)' : ''}
                      <input
                        type={k === 'Email' ? 'email' : 'text'}
                        name={k.toLowerCase()}
                        required={k !== 'Company'}
                        minLength={k === 'Name' ? 2 : undefined}
                        maxLength={k === 'Name' ? 90 : k === 'Email' ? 254 : 130}
                      />
                    </label>
                  ))}
                  <button className={primary}>Add guest</button>
                </form>
              </details>
              <label className="editor-field">
                <span>Filter registrations</span>
                <input
                  type="search"
                  placeholder="Name, company, email or status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
              </label>
              <p>
                {email && !current.hostRegistration
                  ? 'Cancelled registrations receive no further automated emails. Refresh to check provider acceptance. This does not confirm inbox delivery.'
                  : current.meeting || current.stream
                    ? 'Prepare an invitation, send it in your email app, then mark the guest Invited.'
                    : 'Add a private meeting or YouTube Live link to prepare invitations.'}{' '}
                Status changes are saved immediately.
              </p>
            </section>
            {!filtered.length && (
              <p>{list.length ? 'No matching registrations.' : 'No registrations yet.'}</p>
            )}
            {filtered.map((g) => (
              <article key={g.id} className={s.card}>
                <div className={s.row}>
                  <div className={s.grow}>
                    <b>{g.name}</b>
                    <p>
                      {g.email}
                      {g.company ? ' · ' + g.company : ''}
                    </p>
                    {email && !current.hostRegistration && <p>{mailStatus(g, current)}</p>}
                  </div>
                  {g.status !== 'Cancelled' && (current.meeting || current.stream) ? (
                    <a className={s.link} href={share(current, g)}>
                      Prepare invitation ↗
                    </a>
                  ) : (
                    <a className={s.link} href={'mailto:' + encodeURIComponent(g.email)}>
                      Email guest ↗
                    </a>
                  )}
                  <select
                    aria-label={'Status for ' + g.name}
                    value={g.status}
                    onChange={(e) => {
                      const status = e.target.value;
                      void run(() => guestAction({ action: 'guest', id: g.id, status }));
                    }}
                  >
                    {states.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                  <button
                    className={s.remove}
                    onClick={() => {
                      if (confirm('Permanently remove this registration?'))
                        void run(() =>
                          guestAction({ action: 'guest', id: g.id, status: 'remove' }),
                        );
                    }}
                  >
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </>
        )}
      </fieldset>
      <dialog className={s.preview} ref={dialog} onClose={() => setPreview(undefined)}>
        <div className={s.previewBar}>
          <span>Session preview · {preview && phase(preview, Date.now())}</span>
          <button className={action} onClick={() => dialog.current?.close()}>
            Close preview
          </button>
        </div>
        {preview && <Talks preview now={Date.now()} talks={[asPublic(preview, Date.now())]} />}
      </dialog>
    </div>
  );
}
