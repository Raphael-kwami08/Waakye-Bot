// Every call to the backend goes through here, so the login token
// gets attached automatically instead of every screen having to
// remember to do it.
function getToken() {
  return localStorage.getItem('token');
}
function setToken(token) {
  localStorage.setItem('token', token);
}
function clearToken() {
  localStorage.removeItem('token');
}

async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, { ...options, headers });

  if (res.status === 401) {
    clearToken();
    window.location.reload();
    throw new Error('Not logged in');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Something went wrong' }));
    throw new Error(body.error || 'Something went wrong');
  }
  return res.json();
}

export { apiFetch, getToken, setToken, clearToken };
