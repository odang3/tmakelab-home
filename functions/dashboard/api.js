import { reportDates, visitorReport } from '../_lib/analytics.js';
import { configuredSites, json } from '../_lib/sites.js';

export async function onRequestGet({ env, request }) {
  const days = new URL(request.url).searchParams.get('days') ?? '7';
  if (!['7', '30', '90'].includes(days)) return json({ error: 'invalid-period' }, 400);
  const dates = reportDates(Number(days));
  try {
    if (!/^\d+$/.test(env.GA4_PROPERTY_ID || '') || !env.GA4_CLIENT_EMAIL || !env.GA4_PRIVATE_KEY) {
      return json({ error: 'analytics-not-configured' }, 503);
    }
    const result = await visitorReport(env, configuredSites(env), dates, Number(days));
    return json({ ...result, dates, checkedAt: new Date().toISOString() });
  } catch (error) {
    console.error('Dashboard analytics error:', error?.message);
    return json({ error: 'analytics-unavailable' }, 502);
  }
}
