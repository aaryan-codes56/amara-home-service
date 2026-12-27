export async function request(path, { method = 'GET', body, token, signal } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      signal,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error('Could not reach Amara. Check your connection and try again.', { cause: err });
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw Object.assign(new Error(data?.error ?? 'Something went wrong. Try again.'), { status: response.status });
  }
  return data;
}

export const toQuery = (params) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return query && `?${query}`;
};
