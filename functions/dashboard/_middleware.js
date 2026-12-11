import { createRemoteJWKSet, jwtVerify } from 'jose';

let keySet;
let keyIssuer;

export async function onRequest({ env, request, next }) {
  const issuer = env.ACCESS_ISSUER?.replace(/\/$/, '');
  const audience = env.ACCESS_AUD;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow',
  };

  if (!issuer || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer) || !audience) {
    return new Response('운영자 로그인이 아직 설정되지 않았습니다.', { status: 503, headers });
  }
  try {
    if (keyIssuer !== issuer) {
      keySet = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));
      keyIssuer = issuer;
    }
    await jwtVerify(token || '', keySet, {
      issuer,
      audience,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'iat', 'sub'],
    });
  } catch {
    return new Response('운영자 로그인이 필요합니다.', { status: 401, headers });
  }

  const original = await next();
  const response = new Response(original.body, original);
  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
  return response;
}
