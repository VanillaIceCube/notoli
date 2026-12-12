// Only the two connection pages can override the existing post-login landing.
export function connectionReturnTo(value) {
  if (typeof value !== 'string' || !value.startsWith('/')) return null;
  try {
    const url = new URL(value, 'https://notoli.invalid');
    if (
      url.origin === 'https://notoli.invalid' &&
      ['/connections', '/connections/authorize'].includes(url.pathname)
    ) {
      return `${url.pathname}${url.search}`;
    }
  } catch (_err) {
    // Invalid or external destinations fall back to the usual board landing.
  }
  return null;
}

export function loginReturnTo(value) {
  if (
    typeof value === 'string' &&
    /^\/board\/[1-9]\d*\/task\/[1-9]\d*\/?(?:\?list=[1-9]\d*)?$/.test(value)
  ) {
    return value;
  }
  return connectionReturnTo(value);
}

export function loginPath(returnTo) {
  const destination = loginReturnTo(returnTo);
  return destination ? `/login?next=${encodeURIComponent(destination)}` : '/login';
}
