export type UserRole = 'user' | 'organization' | 'admin'
export type ApplicationStatus = 'pending' | 'approved' | 'rejected'

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  created_at: string
}

export interface OrganizationApplication {
  id: string
  organization_name: string
  description: string | None
  status: ApplicationStatus
  created_at: string
  reviewed_at: string | None
}

export interface AuthMeResponse {
  user: User
  organization_application: OrganizationApplication | null
}

export interface AdminApplication {
  id: string
  organization_name: string
  description: string | None
  status: ApplicationStatus
  created_at: string
  reviewed_at: string | None
  applicant_name: string
  applicant_email: string
}

export interface Wishlist {
  id: string
  organization_user_id: string
  title: string
  description: string
  address: string
  image_path: string | null
  created_at: string
  updated_at: string
}

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:8000'

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  })

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const data = await response.json()
      if (typeof data?.detail === 'string') {
        message = data.detail
      } else if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
        message = data.detail[0].msg
      }
    } catch {
      // Ignore non-JSON error responses
    }
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}

export const api = {
  getMe: () => request<AuthMeResponse>('/api/auth/me'),

  devLogin: (payload: { email: string; name: string; sub?: string }) =>
    request<AuthMeResponse & { access_token: string }>('/api/auth/dev-login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () =>
    request<{ message: string }>('/api/auth/logout', {
      method: 'POST',
    }),

  applyAsOrganization: (payload: { organization_name: string; description?: string }) =>
    request<OrganizationApplication>('/api/organizations/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getApplicationStatus: () =>
    request<OrganizationApplication | null>('/api/organizations/application-status'),

  getAdminApplications: (status: ApplicationStatus | '' = 'pending') => {
    const query = status ? `?status=${encodeURIComponent(status)}` : ''
    return request<AdminApplication[]>(`/api/admin/applications${query}`)
  },

  approveApplication: (applicationId: string) =>
    request<AdminApplication>(`/api/admin/applications/${applicationId}/approve`, {
      method: 'PATCH',
    }),

  rejectApplication: (applicationId: string) =>
    request<AdminApplication>(`/api/admin/applications/${applicationId}/reject`, {
      method: 'PATCH',
    }),

  getOrganizationWishlists: () => request<Wishlist[]>('/api/organization/wishlists'),

  submitWishlist: (formData: FormData) =>
    request<Wishlist>('/api/organization/wishlists', {
      method: 'POST',
      body: formData,
    }),
}
