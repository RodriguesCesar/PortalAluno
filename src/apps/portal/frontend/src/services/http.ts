type ErrorBody = {
  message?: string;
  error?: string;
};

const API_URL = process.env.REACT_APP_API_URL ?? 'http://localhost:3000';

function isAuthEndpoint(input: RequestInfo | URL): boolean {
  const url = typeof input === 'string' ? input : input.toString();
  return (
    url.includes('/auth/login') ||
    url.includes('/auth/refresh') ||
    url.includes('/auth/logout')
  );
}

async function performRequest(
  input: RequestInfo | URL,
  init: RequestInit,
  alreadyRetried = false
): Promise<Response> {
  const response = await fetch(input, { credentials: 'include', ...init });

  if (response.status !== 401 || alreadyRetried || isAuthEndpoint(input)) {
    return response;
  }

  const refreshed = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  });

  if (!refreshed.ok) {
    return response;
  }

  return fetch(input, { credentials: 'include', ...init });
}

async function extractErrorMessage(response: Response, fallbackMessage: string): Promise<string> {
  const contentType = response.headers.get('content-type') ?? '';

  if (contentType.includes('application/json')) {
    const data = (await response.json().catch(() => null)) as ErrorBody | null;
    if (data?.message && data.message.trim().length > 0) return data.message;
    if (data?.error && data.error.trim().length > 0) return data.error;
  }

  const text = await response.text().catch(() => '');
  if (text.trim().length > 0) return text;

  return fallbackMessage;
}

export async function requestJson<T>(
  input: RequestInfo | URL,
  init: RequestInit,
  fallbackMessage: string
): Promise<T> {
  const response = await performRequest(input, init);

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, fallbackMessage));
  }

  return response.json() as Promise<T>;
}

export async function request(
  input: RequestInfo | URL,
  init: RequestInit,
  fallbackMessage: string
): Promise<Response> {
  const response = await performRequest(input, init);

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, fallbackMessage));
  }

  return response;
}
