const HOSTED_ORIGIN = 'https://edunava-103256215384.europe-west1.run.app';
const HOSTED_API_URL = `${HOSTED_ORIGIN}/api`;
const HOSTED_SOCKET_URL = HOSTED_ORIGIN;

const isLoopbackUrl = (value: string) => /localhost|127\.0\.0\.1/i.test(value);

const pageIsLoopback = () => {
  if (typeof window === 'undefined') {
    return process.env.NODE_ENV !== 'production';
  }

  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
};

const isRetiredHost = (value: string) => /onrender\.com/i.test(value);

const withApiPath = (value: string) => {
  const trimmed = value.replace(/\/+$/, '');
  if (trimmed === '/api' || /\/api$/i.test(trimmed)) {
    return trimmed;
  }

  return `${trimmed}/api`;
};

const resolveHostedUrl = (configured: string | undefined, hostedUrl: string) => {
  const value = (configured || '').trim();
  if (pageIsLoopback()) {
    return value || hostedUrl;
  }

  if (!value || isLoopbackUrl(value) || isRetiredHost(value)) {
    return hostedUrl;
  }

  return value;
};

export const resolveApiBaseUrl = () =>
  withApiPath(resolveHostedUrl(process.env.REACT_APP_API_URL, HOSTED_API_URL));

export const resolveSocketUrl = (apiBaseUrl: string) =>
  resolveHostedUrl(process.env.REACT_APP_SOCKET_URL, HOSTED_SOCKET_URL).replace(
    /\/api\/?$/,
    ''
  ) || apiBaseUrl.replace(/\/api\/?$/, '');
