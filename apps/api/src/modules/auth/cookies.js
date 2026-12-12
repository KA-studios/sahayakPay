export const REFRESH_COOKIE_NAME = 'sahayakpay_refresh_token';
const REFRESH_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Parses an HTTP Cookie header string into a key-value map.
 * @param {string | undefined} cookieHeader
 * @returns {Record<string, string>}
 */
export function parseCookies(cookieHeader) {
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return {};
  }
  const cookies = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

/**
 * Builds cookie flags matching security requirements (HttpOnly, SameSite=Lax, Secure in prod/HTTPS).
 * @param {{ env?: { NODE_ENV?: string }, req?: import('express').Request }} ctx
 */
export function getRefreshCookieOptions({ env, req } = {}) {
  const isProd = env?.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd || Boolean(req?.secure),
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
  };
}

export function setRefreshCookie(res, refreshToken, ctx) {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions(ctx));
}

export function clearRefreshCookie(res, ctx) {
  const { maxAge: _maxAge, ...clearOptions } = getRefreshCookieOptions(ctx);
  res.clearCookie(REFRESH_COOKIE_NAME, clearOptions);
}
