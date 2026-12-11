/**
 * @INFO: Every HTTP route the frontend calls, in one place.
 * Paths are relative to `VITE_API_BASE_URL`. Change them here when the backend lands.
 */
export const Endpoints = {
  login: import.meta.env.VITE_AUTH_LOGIN_API_ENDPOINT || '/auth/login',
  refresh: import.meta.env.VITE_AUTH_REFRESH_API_ENDPOINT || '/auth/refresh',
  logout: import.meta.env.VITE_AUTH_LOGOUT_API_ENDPOINT || '/auth/logout',
  register: '/auth/register',
  forgotPassword: '/auth/forgot-password',
  resetPassword: '/auth/reset-password',
  me: '/users/me',
  follow: (userId: string) => `/users/${encodeURIComponent(userId)}/followers`,
  posts: '/posts',
  communities: '/communities',
  communityMembers: (communityId: string) => `/communities/${encodeURIComponent(communityId)}/members`,
} as const;
