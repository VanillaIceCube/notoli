// MCP availability depends on connection routes, including pending consent at login.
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

const notePath = /^\/board\/[1-9]\d*\/task\/[1-9]\d*\/?(?:\?list=[1-9]\d*)?$/;

export function loginReturnTo(value) {
  return typeof value === 'string' && notePath.test(value) ? value : connectionReturnTo(value);
}

export function loginPath(returnTo) {
  const destination = loginReturnTo(returnTo);
  return destination ? `/login?next=${encodeURIComponent(destination)}` : '/login';
}
