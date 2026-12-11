const sites = [
  { host: 'tmakelab.com', name: '메인 홈페이지', kind: '홈페이지' },
  { host: 'bamboo.tmakelab.com', name: '대나무 숲', kind: '서비스' },
  { host: 'subway-dungeon.tmakelab.com', name: '한 정거장 던전', kind: '서비스' },
  { host: 'udongna.tmakelab.com', name: '우동나', kind: '서비스' },
];

export function configuredSites(env) {
  const dates = JSON.parse(env.GA4_COLLECTION_STARTS || '{}');
  return sites.map((site) => {
    const since = dates[site.host] ?? null;
    if (since !== null && (
      typeof since !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(since) ||
      new Date(since).toISOString().slice(0, 10) !== since
    )) {
      throw new Error('Invalid collection start date');
    }
    return { ...site, since };
  });
}

export function json(value, status = 200) {
  return Response.json(value, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
