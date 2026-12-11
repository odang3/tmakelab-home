const tokenEndpoint = 'https://oauth2.googleapis.com/token';
const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
});
const dayMs = 86_400_000;

export function dateOffset(date, days) {
  return new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
}

export function seoulDate(now = new Date()) {
  return formatter.format(now);
}

export function reportDates(days, now = new Date()) {
  const today = seoulDate(now);
  return {
    start: dateOffset(today, -days),
    end: dateOffset(today, -1),
    previousStart: dateOffset(today, -2 * days),
    previousEnd: dateOffset(today, -days - 1),
  };
}

function base64Url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function analyticsToken(env) {
  const encode = (value) => base64Url(new TextEncoder().encode(JSON.stringify(value)));
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: env.GA4_CLIENT_EMAIL,
    scope: 'https://www.googleapis.com/auth/analytics.readonly',
    aud: tokenEndpoint,
    iat: now,
    exp: now + 3600,
  };
  const input = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(payload)}`;
  const pem = env.GA4_PRIVATE_KEY.replace(/\\n/g, '\n');
  const keyBytes = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('pkcs8', keyBytes, algorithm, false, ['sign']);
  const signature = await crypto.subtle.sign(algorithm.name, key, new TextEncoder().encode(input));
  const response = await fetch(tokenEndpoint, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${input}.${base64Url(new Uint8Array(signature))}`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Analytics token request failed (${response.status})`);
  const { access_token: token } = await response.json();
  if (!token) throw new Error('Analytics token missing');
  return token;
}

function hostMetrics(row) {
  if (!row) return null;
  const [visitors, views] = row.metricValues.map(({ value }) => Number(value));
  return { visitors, views };
}

const emptyMetrics = { visitors: 0, views: 0 };

export async function visitorReport(env, sites, dates, days) {
  const hosts = sites.filter((site) => site.since && site.since <= dates.end).map(({ host }) => host);
  const unavailable = { current: null, previous: null, daily: [] };
  if (!hosts.length) return { sites: sites.map((site) => ({ ...site, ...unavailable })), limited: false };

  const token = await analyticsToken(env);
  const property = `properties/${env.GA4_PROPERTY_ID}`;
  const metrics = [{ name: 'totalUsers' }, { name: 'screenPageViews' }];
  const dimensionFilter = {
    andGroup: {
      expressions: [
        { filter: { fieldName: 'hostName', inListFilter: { values: hosts } } },
        { filter: { fieldName: 'eventName', stringFilter: { matchType: 'EXACT', value: 'page_view' } } },
      ],
    },
  };
  const report = (startDate, endDate, dimensions) => ({
    dateRanges: [{ startDate, endDate }],
    dimensions: dimensions.map((name) => ({ name })),
    metrics,
    dimensionFilter,
  });
  const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/${property}:batchRunReports`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: [
      report(dates.start, dates.end, ['hostName']),
      report(dates.previousStart, dates.previousEnd, ['hostName']),
      report(dates.start, dates.end, ['hostName', 'date']),
    ] }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Analytics report request failed (${response.status})`);
  const { reports } = await response.json();
  if (reports?.length !== 3) throw new Error('Analytics reports missing');
  const [current, previous, daily] = reports.map(({ rows = [], metadata }) => {
    if (metadata?.timeZone && metadata.timeZone !== 'Asia/Seoul') {
      throw new Error('GA4 property time zone must be Asia/Seoul');
    }
    return {
      rows: new Map(rows.map((row) => [row.dimensionValues.map(({ value }) => value).join('/'), hostMetrics(row)])),
      limited: Boolean(metadata?.subjectToThresholding || metadata?.dataLossFromOtherRow ||
        metadata?.samplingMetadatas?.length),
    };
  });
  const read = (report, key) => report.rows.get(key) ?? (report.limited ? null : emptyMetrics);
  return {
    limited: current.limited || previous.limited || daily.limited,
    sites: sites.map((site) => {
      if (!site.since || site.since > dates.end) return { ...site, ...unavailable };
      return {
        ...site,
        current: read(current, site.host),
        previous: site.since <= dates.previousStart ? read(previous, site.host) : null,
        daily: Array.from({ length: days }, (_, i) => {
          const date = dateOffset(dates.start, i);
          return {
            date,
            visitors: date < site.since ? null : read(daily, site.host + '/' + date.replaceAll('-', ''))?.visitors ?? null,
          };
        }),
      };
    }),
  };
}
