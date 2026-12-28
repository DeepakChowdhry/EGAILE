'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  type PublicTalk as Talk,
  calendar,
  phase,
  start,
  talkDate,
  talkTime,
  youtube,
  submission,
} from '@/lib/talks';
import { supportEmail } from '@/lib/enquiry-options';
import { savedChoice } from '@/lib/traffic-policy';
import s from './Talks.module.css';

type FormKind = 'private' | 'seat' | 'topic';
type Popup =
  | { kind: FormKind; talk?: Talk }
  | { kind: 'video'; channel: 'preview' | 'live' | 'replay'; url: string; title: string };
const pictures = [
  '/images/services/process-gap-assessment-800.webp',
  '/images/services/workflow-automation-800.webp',
  '/images/egaile-sme-workshop.webp',
];
const headings = {
  seat: 'Reserve a seat',
  private: 'Request a private talk',
  topic: 'Suggest a topic',
};
function measure(action: string) {
  try {
    if (savedChoice(localStorage) === 'accepted')
      (window as Window & { gtag?: (...args: unknown[]) => void }).gtag?.(
        'event',
        'expert_talk_' + action,
      );
  } catch {
    /* Optional analytics. */
  }
}
function saveCalendar(t: Talk) {
  const url = URL.createObjectURL(new Blob([calendar(t)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'EGAILE-' + t.date + '.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function Booking({
  kind,
  talk,
  online,
  preview,
}: {
  kind: FormKind;
  talk?: Talk;
  online: boolean;
  preview: boolean;
}) {
  const [emails, setEmails] = useState(false);
  const [pending, setPending] = useState(false),
    [error, setError] = useState(''),
    [done, setDone] = useState(false),
    [draft, setDraft] = useState('');
  const key = useRef('');
  const seat = kind === 'seat';
  const mail = !seat && !online;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (preview || pending) return;
    const data = new FormData(e.currentTarget),
      val = (k: string) => String(data.get(k) || '').trim();
    if (!key.current) key.current = crypto.randomUUID();
    const parsed = submission.safeParse({
      name: val('name'),
      email: val('email'),
      company: val('company'),
      website: val('website'),
      privacy: data.has('privacy'),
      ...(seat
        ? { type: 'seat', session: talk?.id, version: talk?.version }
        : { type: kind, preferred: val('preferred'), message: val('message'), key: key.current }),
    });
    if (!parsed.success) {
      setError('Check your name, email, required fields and privacy acknowledgement.');
      return;
    }
    setError('');
    const entry = parsed.data;
    if (mail && entry.type !== 'seat') {
      const content = [
        'Hello EGAILE,',
        '',
        headings[kind],
        entry.message,
        entry.preferred ? 'Preferred time in IST — ' + entry.preferred : '',
        '',
        entry.name,
        entry.company,
        entry.email,
      ].join('\r\n');
      const href =
        'mailto:' +
        supportEmail +
        '?subject=' +
        encodeURIComponent(headings[kind]) +
        '&body=' +
        encodeURIComponent(content);
      measure(kind + '_email_draft');
      setDraft(href);
      window.location.assign(href);
      return;
    }
    setPending(true);
    try {
      const extra = !seat ? (await import('@/lib/app-check')).appCheckHeaders() : {};
      const res = await fetch('/api/expert-talks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await extra) },
        body: JSON.stringify(entry),
      });
      if (!res.ok) {
        setError(
          res.status === 429
            ? 'Too many requests. Please wait ten minutes and try again.'
            : res.status === 409 || res.status === 422
              ? 'This session changed or closed. Refresh the page for the latest details.'
              : 'We could not confirm your request. Please try again or email ' +
                supportEmail +
                '.',
        );
        return;
      }
      setEmails((await res.json()).email === true);
      setDone(true);
      measure(kind + '_submitted');
    } catch {
      setError('We could not confirm your request. Try again or email ' + supportEmail + '.');
    } finally {
      setPending(false);
    }
  }
  if (done)
    return (
      <div role="status">
        <span className={s.check}>✓</span>
        <h2>{seat ? 'Seat reserved' : 'Request received'}</h2>
        {seat && talk ? (
          <>
            <p>
              {emails
                ? 'Check your inbox for the joining link. If you registered more than 15 minutes in advance, we’ll also email a reminder 15 minutes before the talk. If the email is missing, check spam or contact ' +
                  supportEmail +
                  '.'
                : 'Keep this date in your calendar. Visit this page when the talk starts. For a private meeting, the organiser will share joining details by email.'}
            </p>
            <div className={s.summary}>
              <b>{talk.title}</b>
              <br />
              {talkDate(talk)} · {talkTime(talk)}
            </div>
            <button className="button primary" onClick={() => saveCalendar(talk)}>
              Add to calendar ↓
            </button>
          </>
        ) : (
          <p>
            {kind === 'topic'
              ? 'Thank you for suggesting a session.'
              : 'We’ll contact you to agree on a time.'}
          </p>
        )}
      </div>
    );
  return (
    <form
      onSubmit={submit}
      className={s.form}
      onChange={() => {
        setDraft('');
        setError('');
      }}
    >
      <div className={s.kicker}>EGAILE &nbsp; / &nbsp; 30 MINUTES</div>
      <h2>{headings[kind]}</h2>
      {talk ? (
        <p>
          <b>{talk.title}</b>
          <br />
          {talkDate(talk)} · {talkTime(talk)}
        </p>
      ) : (
        <p>
          {kind === 'private'
            ? 'Tell us what you want to work through. We’ll confirm the expert and time with you.'
            : 'Which factory problem would you like an expert to explain?'}
        </p>
      )}
      <label>
        Name
        <input required name="name" autoComplete="name" minLength={2} maxLength={90} />
      </label>
      <label>
        Email
        <input type="email" name="email" autoComplete="email" required maxLength={254} />
      </label>
      <label>
        Company (optional)
        <input name="company" autoComplete="organization" maxLength={130} />
      </label>
      {kind === 'private' && (
        <label>
          Preferred date and time in IST (optional)
          <input name="preferred" maxLength={90} />
        </label>
      )}
      {!seat && (
        <label>
          {kind === 'topic' ? 'Suggested topic' : 'What would you like to discuss?'}
          <textarea
            required
            name="message"
            rows={3}
            maxLength={1000}
            minLength={8}
            placeholder="Please leave out confidential details."
          />
        </label>
      )}
      <input name="website" hidden tabIndex={-1} autoComplete="off" />
      <label className={s.consent}>
        <input required type="checkbox" name="privacy" />
        <span>
          I agree that EGAILE may use these details to{' '}
          {seat
            ? 'manage my registration and contact me about this talk'
            : 'follow up on this request'}
          .{' '}
          <a target="_blank" rel="noopener" href="/privacy">
            Privacy notice
          </a>
        </span>
      </label>
      {mail && <p>Review the draft and press Send in your email app to reach {supportEmail}.</p>}
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      {draft && (
        <p role="status">
          Your draft is ready. If your email app didn’t open, contact{' '}
          <a href={draft}>{supportEmail}</a>.
        </p>
      )}
      {preview && <p>Preview only. Submissions are disabled.</p>}
      <button disabled={pending || preview} className="button primary">
        {pending
          ? 'Please wait…'
          : mail
            ? 'Open email draft'
            : seat
              ? 'Confirm my seat'
              : 'Send request'}{' '}
        <span aria-hidden="true">→</span>
      </button>
    </form>
  );
}
function Portrait({ talk: t }: { talk: Talk }) {
  return t.photo ? (
    <img className={s.avatar} alt={t.speaker} src={t.photo} width="68" height="68" loading="lazy" />
  ) : (
    <span aria-hidden="true" className={s.avatar}>
      {t.speaker
        .split(/\s+/)
        .slice(0, 2)
        .map((n) => n[0])
        .join('')}
    </span>
  );
}
function Person({ talk: t }: { talk: Talk }) {
  return (
    <div className={s.person}>
      <Portrait talk={t} />
      <div>
        <b>{t.speaker}</b>
        <small>{t.specialty}</small>
      </div>
    </div>
  );
}
function Play() {
  return (
    <span aria-hidden="true" className={s.play}>
      ▶
    </span>
  );
}
export default function Talks({
  talks,
  now,
  online = false,
  preview = false,
}: {
  talks: Talk[];
  now: number;
  online?: boolean;
  preview?: boolean;
}) {
  const [clock, setClock] = useState(now),
    [popup, setPopup] = useState<Popup | null>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    router = useRouter();
  useEffect(() => {
    setClock(now);
    if (preview) return;
    const update = () => {
      const time = Date.now();
      if (talks.some((t) => phase(t, now) !== phase(t, time))) router.refresh();
      setClock(time);
    };
    const id = setInterval(update, 15000);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', update);
    };
  }, [now, preview, talks, router]);
  function open(p: Popup) {
    setPopup(p);
    dialog.current?.showModal();
    if (!preview) measure(p.kind === 'video' ? p.channel : p.kind);
  }
  const ordered = [...talks].sort((a, b) => start(a) - start(b));
  const [featured, ...upcoming] = ordered.filter(
    (t) => phase(t, clock) === 'Live' || phase(t, clock) === 'Upcoming',
  );
  const past = ordered
    .filter(
      (t) =>
        ['Ended', 'Recorded'].includes(phase(t, clock)) && (t.replay || t.replayPlanned || preview),
    )
    .reverse();
  const speakers = [
    ...new Map(
      [
        ...past.slice().reverse(),
        ...upcoming.slice().reverse(),
        ...(featured ? [featured] : []),
      ].map((t) => [t.speaker.toLowerCase(), t]),
    ).values(),
  ].reverse();
  const live = featured && phase(featured, clock) === 'Live';
  function reserve(t: Talk, small = false) {
    const label = small ? 'Reserve' : 'Reserve a seat';
    if (phase(t, clock) === 'Live')
      return t.stream ? (
        <button
          className="button primary"
          onClick={() => open({ kind: 'video', channel: 'live', url: t.stream, title: t.title })}
        >
          Join live talk <span aria-hidden="true">→</span>
        </button>
      ) : (
        <b>Live now · Use your invitation to join</b>
      );
    if (t.closed) return <b>Registration closed</b>;
    if (t.hostRegistration)
      return (
        <a
          className="button primary"
          href={t.hostRegistration}
          onClick={() => {
            if (!preview) measure('host_registration');
          }}
          target="_blank"
          rel="noopener noreferrer"
        >
          {label} <span aria-hidden="true">→</span>
        </a>
      );
    return (
      <button className="button primary" onClick={() => open({ kind: 'seat', talk: t })}>
        {label} <span aria-hidden="true">→</span>
      </button>
    );
  }
  const ask = (
    <button className={s.link} onClick={() => open({ kind: 'private' })}>
      Request a private talk <span aria-hidden="true">→</span>
    </button>
  );
  return (
    <div className={s.root}>
      <section className={s.hero} id={featured ? 'session-' + featured.id : 'next-talk'}>
        <div className={s.scene}>
          <img
            src="/images/egaile-sme-operations.webp"
            width={1000}
            height={750}
            alt="A production team reviewing inspection records on the factory floor"
            fetchPriority="high"
          />
          {featured?.teaser && !live && (
            <button
              className={s.watch}
              onClick={() =>
                open({
                  kind: 'video',
                  channel: 'preview',
                  url: featured.teaser,
                  title: featured.title,
                })
              }
            >
              <Play />
              Watch preview
            </button>
          )}
        </div>
        <div className="container">
          <div className={s.intro}>
            <div className={s.kicker}>
              {featured
                ? (live ? 'LIVE NOW' : 'NEXT LIVE TALK') + '  /  INDUSTRIAL EXPERT TALKS'
                : 'EGAILE  /  INDUSTRIAL EXPERT TALKS'}
            </div>
            <h1>
              {featured?.title || (
                <>
                  Industrial expert talks.
                  <br />
                  <em>30 minutes.</em>
                </>
              )}
            </h1>
            <p>
              {featured?.description ||
                'Bring a factory problem to an industry expert. Explore quality checks, production delays and logistics decisions with examples from the shop floor.'}
            </p>
            {featured && (
              <>
                <Person talk={featured} />
                <div className={s.date}>
                  <span>{talkDate(featured)}</span>
                  <span>{talkTime(featured)}</span>
                  <span>Online</span>
                </div>
              </>
            )}
            <div className={s.actions}>
              {featured ? (
                <>
                  {reserve(featured)}
                  {ask}
                </>
              ) : (
                <>
                  <button className="button primary" onClick={() => open({ kind: 'private' })}>
                    Request a private talk <span aria-hidden="true">→</span>
                  </button>
                  <button className={s.link} onClick={() => open({ kind: 'topic' })}>
                    Suggest a topic <span aria-hidden="true">→</span>
                  </button>
                </>
              )}
            </div>
            <div className={s.duration}>
              20-minute walkthrough <span>+</span> 10 minutes for your questions
            </div>
          </div>
        </div>
      </section>
      {upcoming.length > 0 && (
        <section className={'container ' + s.section}>
          <div className={s.heading}>
            <h2>Coming up next</h2>
            {past.length > 0 && <a href="#replays">Watch past talks ↓</a>}
          </div>
          {upcoming.map((t) => (
            <article key={t.id} id={'session-' + t.id} className={s.schedule}>
              <div>
                <strong>{t.date.slice(-2)}</strong>{' '}
                <b>
                  {talkDate(t).split(' ')[2]} {t.date.slice(0, 4)}
                </b>
              </div>
              <div>
                <h3>{t.title}</h3>
                <small>
                  {talkDate(t)} · {talkTime(t)}
                </small>
                <details>
                  <summary>Session details</summary>
                  <p>{t.description}</p>
                  {t.teaser && (
                    <button
                      className={s.link}
                      onClick={() =>
                        open({ kind: 'video', channel: 'preview', url: t.teaser, title: t.title })
                      }
                    >
                      Watch preview ↗
                    </button>
                  )}
                </details>
              </div>
              <Person talk={t} />
              {reserve(t, true)}
            </article>
          ))}
        </section>
      )}
      {!featured && (
        <section className={'container ' + s.section}>
          <div className={s.heading}>
            <h2>Next live session</h2>
            {past.length > 0 && <a href="#replays">Watch past talks ↓</a>}
          </div>
          <p className={s.announce}>
            We’ll announce the next date and speaker here. You can request a private session for
            your team in the meantime.
          </p>
          {!past.length && (
            <div className={s.grid}>
              {[
                [
                  'Quality control',
                  'Why do the same weld defects keep returning?',
                  'Trace a repeat fault from inspection back to the process that produced it.',
                ],
                [
                  'Production',
                  'Where does time go between shifts?',
                  'Compare planned output with actual run time to find gaps in the handover.',
                ],
                [
                  'Logistics',
                  'Should you own a truck or hire one?',
                  'Compare load frequency, empty trips and running costs across factory locations.',
                ],
              ].map(([name, q, d], i) => (
                <article key={name} className={s.topic}>
                  <img loading="lazy" src={pictures[i]} alt="" width={800} height={500} />
                  <div className={s.kicker}>Sample topic · {name}</div>
                  <h3>{q}</h3>
                  <p>{d}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
      {past.length > 0 && (
        <section className={'container ' + s.section} id="replays">
          <div className={s.heading}>
            <h2>Watch past talks</h2>
          </div>
          <div className={s.grid}>
            {past.map((t, i) => (
              <article id={'session-' + t.id} key={t.id}>
                {t.replay ? (
                  <button
                    className={s.poster}
                    aria-label={'Watch replay of ' + t.title}
                    onClick={() =>
                      open({ kind: 'video', channel: 'replay', url: t.replay, title: t.title })
                    }
                  >
                    <img
                      width={800}
                      height={500}
                      loading="lazy"
                      src={pictures[i % pictures.length]}
                      alt=""
                    />
                    <Play />
                  </button>
                ) : (
                  <div className={s.pending}>Recording coming soon</div>
                )}
                <div className={s.kicker}>{talkDate(t)}</div>
                <h3>{t.title}</h3>
                <p>
                  {t.speaker}
                  {t.replay ? ' · YouTube' : ''}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}
      {speakers.length > 0 && (
        <section className={s.grey}>
          <div className={'container ' + s.section}>
            <div className={s.heading}>
              <h2>Meet the experts</h2>
            </div>
            <div className={s.grid}>
              {speakers.map((t) => (
                <article key={t.id}>
                  <Person talk={t} />
                  {t.bio && <p>{t.bio}</p>}
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
      <section className={s.closing}>
        <div className={'container ' + s.heading}>
          <div>
            <h2>Have a question about your factory?</h2>
            <p>Ask for a 30-minute discussion focused on your team’s priorities.</p>
          </div>
          {ask}
        </div>
      </section>
      <dialog
        ref={dialog}
        className={popup?.kind === 'video' ? s.video : s.dialog}
        aria-label={
          popup?.kind === 'video' ? popup.title : popup ? headings[popup.kind] : 'Expert talks'
        }
        onClose={() => setPopup(null)}
      >
        <button
          type="button"
          className={s.close}
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
        {popup &&
          (popup.kind === 'video' ? (
            <>
              <h2>{popup.title}</h2>
              <iframe
                src={'https://www.youtube-nocookie.com/embed/' + youtube(popup.url) + '?autoplay=1'}
                title={popup.title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
              <a
                target="_blank"
                rel="noopener noreferrer"
                href={'https://www.youtube.com/watch?v=' + youtube(popup.url)}
              >
                Open on YouTube ↗
              </a>
            </>
          ) : (
            <Booking kind={popup.kind} talk={popup.talk} online={online} preview={preview} />
          ))}
      </dialog>
    </div>
  );
}
