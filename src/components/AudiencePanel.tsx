'use client';
import { useEffect, useState } from 'react';
import { report, total, type Counters, type Day } from '@/lib/audience';
import { VisitorLocations } from './VisitorLocations';
import styles from './AudiencePanel.module.css';

const number = (n: number) => n.toLocaleString('en-IN');
const label = (date: string) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
function Ranking({ title, rows, empty }: { title: string; rows: Counters; empty: string }) {
  const all = Object.entries(rows).sort((a, b) => b[1] - a[1]);
  return (
    <section className={'editor-card ' + styles.ranking}>
      <h2>{title}</h2>
      {!all.length && <p>{empty}</p>}
      {all.map(([key, value]) => (
        <div key={key} className={styles.rank}>
          <span>{key}</span>
          <b>{number(value)}</b>
          <span aria-hidden="true" style={{ width: (100 * value) / all[0][1] + '%' }} />
        </div>
      ))}
    </section>
  );
}
export function AudiencePanel({ local }: { local: boolean }) {
  const [period, setPeriod] = useState(7);
  const [days, setDays] = useState<Day[]>([]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError(false);
    fetch('/api/admin/analytics', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!controller.signal.aborted) setDays(data.days);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDays([]);
          setError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [reload]);
  const { sums, visitors, trend } = report(days.slice(-period));
  const max = Math.max(1, ...trend.flatMap((d) => [d.browsers, d.ai]));
  const metrics = [
    ['Estimated visitors', visitors, 'Browsers that opted in'],
    ['Browser requests', total(sums.browsers), 'Public page loads'],
    ['AI requests', total(sums.ai), Object.keys(sums.agents).length + ' recognised agents'],
    ['AI referrals', total(sums.referrals), 'Included in browser requests'],
  ] as const;
  return (
    <div className={styles.panel}>
      <div className={styles.controls}>
        <div role="group" aria-label="Reporting period">
          {[1, 7, 30].map((n) => (
            <button key={n} aria-pressed={period === n} onClick={() => setPeriod(n)}>
              {n === 1 ? 'Today' : n + ' days'}
            </button>
          ))}
        </div>
        <span>
          {trend.length > 0 &&
            (period === 1
              ? label(trend[0].date)
              : label(trend[0].date) + ' – ' + label(trend.at(-1)!.date))}{' '}
          · IST
        </span>
        <button className="editor-button" disabled={busy} onClick={() => setReload((i) => i + 1)}>
          {busy ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      {error && <p role="alert">Could not load analytics. Refresh or sign in again.</p>}
      {days.length > 0 && (
        <>
          <div className={styles.metrics}>
            {metrics.map(([title, value, hint]) => (
              <div key={title}>
                {title}
                <strong>{number(value)}</strong>
                <small>{hint}</small>
              </div>
            ))}
          </div>
          <section className={'editor-card ' + styles.chart}>
            <h2>Page requests</h2>
            <div className={styles.legend}>
              <span>Browsers</span>
              <span>AI tools</span>
            </div>
            {max === 1 && !total(sums.browsers) && !total(sums.ai) ? (
              <p>No browser or AI requests recorded for this period yet.</p>
            ) : (
              <div className={styles.plot}>
                {trend.map((day, i) => {
                  const text =
                    label(day.date) +
                    ' · ' +
                    day.browsers +
                    ' browser requests · ' +
                    day.ai +
                    ' AI requests · ' +
                    day.visitors +
                    ' opt-in visitors';
                  return (
                    <div key={day.date} title={text} role="img" aria-label={text}>
                      <i style={{ height: (day.browsers / max) * 100 + '%' }} />
                      <i style={{ height: (day.ai / max) * 100 + '%' }} />
                      {(period <= 7 || i === 0 || i === 14 || i === 29) && (
                        <small>{label(day.date)}</small>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <details>
              <summary>Daily counts</summary>
              <table>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Visitors</th>
                    <th>Browser requests</th>
                    <th>AI requests</th>
                  </tr>
                </thead>
                <tbody>
                  {[...trend].reverse().map((d) => (
                    <tr key={d.date}>
                      <td>{label(d.date)}</td>
                      <td>{number(d.visitors)}</td>
                      <td>{number(d.browsers)}</td>
                      <td>{number(d.ai)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </section>
          <VisitorLocations key={period} places={sums.locations} />
          <div className={styles.grid}>
            <Ranking title="AI agents" rows={sums.agents} empty="No recognised AI agents yet." />
            <Ranking
              title="Visits from AI tools"
              rows={sums.referrals}
              empty="No browser requests with a recognised AI referrer yet."
            />
            <Ranking
              title="Pages requested by browsers"
              rows={sums.browsers}
              empty="No browser requests yet."
            />
            <Ranking title="Pages requested by AI" rows={sums.ai} empty="No AI requests yet." />
          </div>
          <section className={'editor-card ' + styles.note}>
            <h2>How to read these numbers</h2>
            <p>
              Search crawlers made <b>{number(total(sums.search))}</b> requests. Other bots and
              unclassified clients made <b>{number(total(sums.other))}</b>. Both are counted
              separately.
            </p>
            <p>
              Visitors are estimated from browsers that allow analytics. One person can use several
              devices. A returning browser counts once in the selected period. Requests include
              repeat loads and exclude internal app navigation, admin and preview pages.
            </p>
            <p>
              AI agents identify themselves in request headers. These labels can be imitated or
              missing. An AI referral is a browser request with a known AI site as its source.
              Neither measure confirms a citation.
            </p>
            <p>
              {local
                ? 'Local workspace. Live collection is off.'
                : 'Collection began on 28 December 2026. Earlier activity is unavailable.'}
            </p>
          </section>
        </>
      )}
    </div>
  );
}
