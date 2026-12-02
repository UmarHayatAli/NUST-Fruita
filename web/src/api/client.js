// The one place the web app talks to the API (spec 12.1). Every call:
//   - sends the session cookie (credentials: 'include'),
//   - adds "X-Requested-With: fruita", which the server requires on changes (CSRF, spec 11),
//   - turns error replies {"error": {code, message, details}} into an ApiError.

export class ApiError extends Error {
  constructor({ status, code, message, details }) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// The AuthProvider registers a function here, so that a "session ended" reply from ANY call
// logs the user out in the app (spec 12.1).
let onSessionEnded = () => {};
export function setSessionEndedHandler(handler) {
  onSessionEnded = handler;
}

// body: a plain object is sent as JSON; a FormData (file upload) is sent as it is, and the
// browser sets the multipart Content-Type itself.
// headers: extra request headers, e.g. { 'Idempotency-Key': uuid } when placing an order.
export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const isForm = body instanceof FormData;
  const isJson = body !== undefined && !isForm;
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'include',
      headers: {
        'X-Requested-With': 'fruita',
        ...(isJson && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: isJson ? JSON.stringify(body) : body,
    });
  } catch {
    throw new ApiError({
      status: 0,
      code: 'ERR_NETWORK',
      message: 'Cannot reach the shop. Check your internet connection.',
    });
  }

  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (response.ok) return data;

  const error = new ApiError({
    status: response.status,
    code: data?.error?.code ?? 'ERR_UNKNOWN',
    message: data?.error?.message ?? 'Something went wrong',
    details: data?.error?.details,
  });
  // 401 "please log in / session ended" (not a wrong password, which is ERR_BAD_CREDENTIALS).
  if (error.code === 'ERR_UNAUTHENTICATED') onSessionEnded();
  throw error;
}
