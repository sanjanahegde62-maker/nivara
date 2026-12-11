import axios from 'axios';

function isPublicAuthRequest(url?: string) {
  const requestPath = url?.split('?')[0].replace(/\/+$/, '');
  return (
    requestPath === '/auth/login' ||
    requestPath === '/auth/register' ||
    requestPath === '/auth/google' ||
    requestPath === '/auth/forgot-password' ||
    requestPath === '/auth/reset-password' ||
    requestPath === '/auth/verify-email' ||
    requestPath === '/auth/resend-verification' ||
    requestPath === '/invitations/accept' ||
    requestPath === '/invitations/accept-by-code' ||
    requestPath === '/invitations/lookup' ||
    requestPath === '/units/available'
  );
}

function isPublicPage() {
  const pagePath = window.location.pathname.replace(/\/+$/, '') || '/';
  return pagePath === '/' || pagePath === '/login' || pagePath === '/register';
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:8080',
  timeout: 65000,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT on every request
api.interceptors.request.use((config) => {
  if (isPublicAuthRequest(config.url)) {
    // Public auth endpoints must not inherit stale credentials from a previous session.
    delete config.headers.Authorization;
    return config;
  }

  const token = localStorage.getItem('nivara_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Clear expired credentials on 401, but only redirect when the current page is protected.
api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 && !isPublicAuthRequest(err.config?.url)) {
      localStorage.removeItem('nivara_token');
      localStorage.removeItem('nivara_user');
      window.dispatchEvent(new Event('nivara:session-expired'));
      if (!isPublicPage()) window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;
