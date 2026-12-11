import { configuredSites, json } from './_lib/sites.js';
import { seoulDate } from './_lib/analytics.js';

export function onRequestGet({ env, request }) {
  const host = new URL(request.url).searchParams.get('host');
  const origin = request.headers.get('Origin');
  const site = configuredSites(env).find((site) => site.host === host);
  const id = env.GA4_MEASUREMENT_ID;
  const enabled = site?.since && site.since <= seoulDate() && /^G-[A-Z0-9]+$/.test(id || '') &&
    (!origin || origin === `https://${site.host}`);
  const response = json({ measurementId: enabled ? id : null });
  if (site && origin === `https://${site.host}`) {
    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Vary', 'Origin');
  }
  return response;
}
