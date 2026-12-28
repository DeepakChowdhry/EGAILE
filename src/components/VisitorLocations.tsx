import { useState } from 'react';
import { total, type Counters } from '@/lib/audience';
import styles from './AudiencePanel.module.css';

const names = new Intl.DisplayNames(['en-IN'], { type: 'region', fallback: 'none' });
function countryName(code: string) {
  return code ? (names.of(code) ?? code) : 'Unknown';
}
function LocationTable({ title, rows }: { title: 'Country' | 'City'; rows: Counters }) {
  const [expanded, setExpanded] = useState(false);
  const sum = total(rows);
  const sorted = Object.entries(rows).sort(
    ([a, x], [b, y]) => Number(!a) - Number(!b) || y - x || a.localeCompare(b),
  );
  return (
    <div className={styles.places}>
      <table aria-label={'Estimated visitors by ' + title.toLowerCase()}>
        <thead>
          <tr>
            <th scope="col">{title}</th>
            <th scope="col">Visitors</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          {(expanded ? sorted : sorted.slice(0, 5)).map(([place, count]) => {
            const [code, region, city] = place.split('|');
            const share = (100 * count) / sum;
            return (
              <tr key={place}>
                <th scope="row">
                  {title === 'Country' ? (
                    countryName(code)
                  ) : (
                    <>
                      {city || 'Unknown'}
                      {code && (
                        <small>{[region, countryName(code)].filter(Boolean).join(', ')}</small>
                      )}
                    </>
                  )}
                </th>
                <td>{count.toLocaleString('en-IN')}</td>
                <td>
                  <span>{share < 0.1 ? '<0.1' : Number(share.toFixed(1))}%</span>
                  <div aria-hidden="true">
                    <i style={{ width: share + '%' }} />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {sorted.length > 5 && (
        <button
          type="button"
          className="editor-button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Show fewer' : 'Show all ' + sorted.length}{' '}
          {title === 'Country' ? 'countries' : 'cities'}
        </button>
      )}
    </div>
  );
}

export function VisitorLocations({ places }: { places: Counters }) {
  const [selected, setSelected] = useState('*');
  const countries: Counters = {};
  for (const [place, count] of Object.entries(places)) {
    const code = place.split('|')[0];
    countries[code] = (countries[code] ?? 0) + count;
  }
  const filter = Object.hasOwn(countries, selected) ? selected : '*';
  const cities = Object.fromEntries(
    Object.entries(places).filter(([place]) => filter === '*' || place.split('|')[0] === filter),
  );
  const codes = Object.keys(countries).sort((a, b) => countryName(a).localeCompare(countryName(b)));
  return (
    <section className={'editor-card ' + styles.locations} aria-label="Visitor locations">
      <h2>Visitor locations</h2>
      {!codes.length ? (
        <p>No visitors have opted in during this period.</p>
      ) : (
        <>
          <p>
            Each visitor counts once at their first location in this period. Locations are
            approximate and may reflect a mobile network or VPN.
          </p>
          <div className={styles.locationGrid}>
            <div>
              <h3>By country</h3>
              <LocationTable title="Country" rows={countries} />
            </div>
            <div>
              <div className={styles.cityFilter}>
                <h3>By city</h3>
                <select
                  aria-label="Filter cities by country"
                  value={filter}
                  onChange={(event) => setSelected(event.target.value)}
                >
                  <option value="*">All countries</option>
                  {codes.map((code) => (
                    <option key={code} value={code}>
                      {countryName(code)}
                    </option>
                  ))}
                </select>
              </div>
              <LocationTable key={filter} title="City" rows={cities} />
            </div>
          </div>
          <p>
            City percentages reflect the country filter. Unknown includes earlier visits and
            locations we could not determine.
          </p>
        </>
      )}
    </section>
  );
}
