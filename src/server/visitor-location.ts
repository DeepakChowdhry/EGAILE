// Read only Vercel's coarse location metadata. No IP, coordinates or browser-provided city.
export function visitorLocation(headers: Pick<Headers, 'get'>) {
  const country = headers.get('x-vercel-ip-country')?.toUpperCase() || '';
  if (!/^[A-Z]{2}$/.test(country) || country === 'ZZ') return '';
  const raw = headers.get('x-vercel-ip-city');
  if (!raw || raw.length > 720) return country;
  let city: string;
  try {
    city = decodeURIComponent(raw.replace(/\+/g, ' ')).normalize('NFC').trim().replace(/ +/g, ' ');
  } catch {
    return country;
  }
  if (
    !/^[\p{L}][\p{L}\p{M}\p{N} .’'()-]{0,79}$/u.test(city) ||
    /^(?:unknown|null|undefined)$/i.test(city)
  )
    return country;
  const region = headers.get('x-vercel-ip-country-region')?.toUpperCase() || '';
  return [country, /^[A-Z0-9]{1,3}$/.test(region) ? region : '', city].join('|');
}

export function visitCounters(gap: number, location: string) {
  const counts: ['gaps' | 'locations', string][] = [['gaps', String(gap)]];
  if (location) counts.push(['locations', gap + '|' + location]);
  return counts;
}
