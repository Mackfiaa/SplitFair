const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');
const TOKEN_KEY = 'splitfair_token';
const USER_KEY = 'splitfair_user';

export function getAssetUrl(assetPath) {
  if (!assetPath) {
    return '';
  }
  if (/^https?:\/\//i.test(assetPath)) {
    return assetPath;
  }
  return `${API_BASE_URL}${assetPath.startsWith('/') ? '' : '/'}${assetPath}`;
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export function getStoredUser() {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setStoredUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuthStorage() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function apiFetch(path, options = {}) {
  const { method = 'GET', body, headers = {}, skipAuth = false } = options;
  const requestHeaders = { ...headers };

  if (!skipAuth) {
    const token = getToken();
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`;
    }
  }

  const fetchOptions = {
    method,
    headers: requestHeaders,
  };

  if (body !== undefined) {
    if (body instanceof FormData) {
      fetchOptions.body = body;
    } else {
      requestHeaders['Content-Type'] = 'application/json';
      fetchOptions.body = JSON.stringify(body);
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, fetchOptions);
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : null;

  if (!response.ok) {
    if (response.status === 401 && !skipAuth) {
      clearAuthStorage();
    }
    const error = new Error((data && data.message) || 'Terjadi kesalahan pada server');
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const authApi = {
  login(payload) {
    return apiFetch('/api/auth/login', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
  },
  register(payload) {
    return apiFetch('/api/auth/register', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
  },
  me() {
    return apiFetch('/api/auth/me');
  },
  updateMe(payload) {
    return apiFetch('/api/auth/me', {
      method: 'PUT',
      body: payload,
    });
  },
};

export const dashboardApi = {
  get() {
    return apiFetch('/api/dashboard');
  },
};

export const groupsApi = {
  list(category) {
    const query = category && category !== 'Semua'
      ? `?category=${encodeURIComponent(category)}`
      : '';
    return apiFetch(`/api/groups${query}`);
  },
  create(payload) {
    return apiFetch('/api/groups', {
      method: 'POST',
      body: payload,
    });
  },
  join(inviteCode) {
    return apiFetch('/api/groups/join', {
      method: 'POST',
      body: { invite_code: inviteCode },
    });
  },
  summary(groupId) {
    return apiFetch(`/api/groups/${groupId}/summary`);
  },
};

export const expensesApi = {
  list(groupId) {
    return apiFetch(`/api/groups/${groupId}/expenses`);
  },
  create(groupId, formData) {
    return apiFetch(`/api/groups/${groupId}/expenses`, {
      method: 'POST',
      body: formData,
    });
  },
  remove(groupId, expenseId) {
    return apiFetch(`/api/groups/${groupId}/expenses/${expenseId}`, {
      method: 'DELETE',
    });
  },
};

export const settlementsApi = {
  list(groupId) {
    return apiFetch(`/api/groups/${groupId}/settlements`);
  },
  create(groupId, formData) {
    return apiFetch(`/api/groups/${groupId}/settlements`, {
      method: 'POST',
      body: formData,
    });
  },
  verify(groupId, settlementId, payload) {
    return apiFetch(`/api/groups/${groupId}/settlements/${settlementId}/verify`, {
      method: 'PATCH',
      body: payload,
    });
  },
};

export const historyApi = {
  list(params = {}) {
    const search = new URLSearchParams();
    if (params.type) {
      search.set('type', params.type);
    }
    if (params.status) {
      search.set('status', params.status);
    }
    if (params.group_id) {
      search.set('group_id', String(params.group_id));
    }
    const qs = search.toString();
    return apiFetch(`/api/history${qs ? `?${qs}` : ''}`);
  },
};

export const notificationsApi = {
  list() {
    return apiFetch('/api/notifications');
  },
  markRead(id) {
    return apiFetch(`/api/notifications/${id}/read`, {
      method: 'PATCH',
    });
  },
  markAllRead() {
    return apiFetch('/api/notifications/read-all', {
      method: 'PATCH',
    });
  },
};
