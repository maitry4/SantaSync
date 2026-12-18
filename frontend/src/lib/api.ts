import type { LocationData } from './location'

export type { LocationData }

export type UserRole = 'user' | 'organization' | 'admin'
export type ApplicationStatus = 'pending' | 'approved' | 'rejected'

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  location_place_id?: string | null
  location_formatted?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
  show_city_to_participants?: boolean
  created_at: string
}

export interface DeliveryAddressInput {
  recipient_name: string
  address_line1: string
  area_locality?: string | null
  city?: string | null
  state?: string | null
  postal_code?: string | null
  country?: string | null
  landmark?: string | null
  phone: string
  place_id?: string | null
  formatted_address?: string | null
  latitude?: number | null
  longitude?: number | null
}

export interface DeliveryAddress extends DeliveryAddressInput {
  id: string
  user_id: string
  created_at: string
  updated_at: string
}

export interface OrganizationApplication {
  id: string
  organization_name: string
  description: string | null
  recipient_name?: string | null
  address_line1?: string | null
  area_locality?: string | null
  postal_code?: string | null
  landmark?: string | null
  contact_phone?: string | null
  location_formatted?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
  status: ApplicationStatus
  created_at: string
  reviewed_at: string | null
}

export interface AuthMeResponse {
  user: User
  organization_application: OrganizationApplication | null
}

export interface AdminApplication {
  id: string
  organization_name: string
  description: string | null
  recipient_name?: string | null
  address_line1?: string | null
  area_locality?: string | null
  postal_code?: string | null
  landmark?: string | null
  contact_phone?: string | null
  location_formatted?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
  status: ApplicationStatus
  created_at: string
  reviewed_at: string | null
  applicant_name: string
  applicant_email: string
}

export type WishStatus = 'available' | 'claimed' | 'fulfilled'

export interface Wishlist {
  id: string
  organization_user_id: string
  title: string
  description: string | null
  approximate_price: number | string
  address: string
  address_details?: string | null
  recipient_name?: string | null
  address_line1?: string | null
  area_locality?: string | null
  postal_code?: string | null
  landmark?: string | null
  contact_phone?: string | null
  location_place_id?: string | null
  location_formatted?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
  latitude?: number | null
  longitude?: number | null
  image_path: string | null
  status: WishStatus
  claimed_by_user_id: string | null
  claimed_by_name: string | null
  claimed_by_email: string | null
  expected_delivery_date: string | null
  expected_delivery_time: string | null
  claimed_at: string | null
  fulfilled_at: string | null
  not_received_count: number
  created_at: string
  updated_at: string
}

export interface PublicWish {
  id: string
  organization_name: string
  title: string
  description: string | null
  approximate_price: number | string
  city?: string | null
  state?: string | null
  country?: string | null
  location_display?: string | null
  image_path: string | null
  status: WishStatus
  created_at: string
}

export interface WishlistStatusCounts {
  all: number
  available: number
  claimed: number
  fulfilled: number
}

export interface PaginatedWishlists {
  items: Wishlist[]
  total: number
  page: number
  page_size: number
  total_pages: number
  counts: WishlistStatusCounts
}

export interface PaginatedPublicWishes {
  items: PublicWish[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export interface UserClaimedWish {
  id: string
  organization_name: string
  title: string
  description: string | null
  approximate_price: number | string
  address: string
  address_details?: string | null
  recipient_name?: string | null
  address_line1?: string | null
  area_locality?: string | null
  postal_code?: string | null
  landmark?: string | null
  contact_phone?: string | null
  location_formatted?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
  image_path: string | null
  status: WishStatus
  expected_delivery_date: string | null
  expected_delivery_time: string | null
  claimed_at: string | null
  fulfilled_at: string | null
}

export type EventStatus = 'open' | 'drawn' | 'completed'

export interface SecretSantaEvent {
  id: string
  host_user_id: string
  host_name: string
  name: string
  description: string | null
  budget: number | string
  currency: string
  exchange_date: string
  joining_deadline: string
  location?: LocationData | null
  invite_code: string
  late_joining_enabled: boolean
  post_draw_joining_enabled?: boolean
  status: EventStatus
  memory_generated?: boolean
  memory_generated_at?: string | null
  participant_count: number
  pending_rematch_count?: number
  my_participant_status?: 'active' | 'pending_rematch' | 'removed' | 'withdrawn'
  is_host: boolean
  created_at: string
  updated_at: string
}

export interface EventInvitePreview {
  id: string
  name: string
  description: string | null
  budget: number | string
  currency: string
  exchange_date: string
  joining_deadline: string
  location?: LocationData | null
  invite_code: string
  late_joining_enabled: boolean
  post_draw_joining_enabled?: boolean
  status: EventStatus
  host_name: string
  participant_count: number
  already_joined: boolean
  can_join: boolean
  join_blocked_reason: string | null
}

export interface EventParticipant {
  id: string
  user_id: string
  name: string
  city?: string | null
  status?: 'active' | 'pending_rematch' | 'removed' | 'withdrawn'
  is_host: boolean
  joined_late: boolean
  joined_at: string
}

export interface ParticipantWishlistItem {
  id: string
  event_id: string
  participant_id: string
  item_name: string
  description: string | null
  product_url: string | null
  created_at: string
  updated_at: string
}

export interface PairingRestriction {
  id: string
  event_id: string
  restricted_user_id: string
  restricted_user_name: string
  created_at: string
}

export interface MyAssignment {
  event_id: string
  event_name: string
  budget: number | string
  currency: string
  exchange_date: string
  recipient_user_id: string
  recipient_name: string
  recipient_city?: string | null
  recipient_wishlist: ParticipantWishlistItem[]
}

export interface DrawResponse {
  event_id: string
  status: EventStatus
  participant_count: number
  message: string
}

export interface RematchResponse {
  event_id: string
  status: EventStatus
  active_participant_count: number
  preserved_assignments_count: number
  updated_assignments_count: number
  message: string
}

export interface RemoveParticipantResponse {
  participant_id: string
  participant_name: string
  remaining_participant_count: number
  message: string
}

export type MemoryPhotoType = 'self' | 'gift'

export interface MyMemoryUploadStatus {
  event_id: string
  event_status: EventStatus
  memory_generated: boolean
  memory_generated_at: string | null
  has_self_photo: boolean
  has_gift_photo: boolean
  self_photo_url: string | null
  gift_photo_url: string | null
  uploads_complete: boolean
}

export interface ParticipantMemoryProgress {
  participant_id: string
  name: string
  has_self_photo: boolean
  has_gift_photo: boolean
  uploads_complete: boolean
}

export interface OrganizerMemoryReadiness {
  event_id: string
  event_status: EventStatus
  total_active_participants: number
  completed_uploads_count: number
  pending_uploads_count: number
  ready_to_generate: boolean
  memory_generated: boolean
  memory_generated_at: string | null
  participants: ParticipantMemoryProgress[]
}

export interface MemoryCard {
  assignment_id: string
  recipient_participant_id: string
  recipient_name: string
  santa_participant_id: string
  santa_name: string
  recipient_photo_url: string
  santa_photo_url: string
  gift_photo_url: string
}

export interface EventMemory {
  event_id: string
  event_name: string
  generated_at: string | null
  is_preview: boolean
  cards: MemoryCard[]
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

  createCognitoSession: (token: string) =>
    request<AuthMeResponse>('/api/auth/cognito-session', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),

  logout: () =>
    request<{ message: string }>('/api/auth/logout', {
      method: 'POST',
    }),

  getMyDeliveryAddress: () => request<DeliveryAddress | null>('/api/addresses/me'),

  saveMyDeliveryAddress: (payload: DeliveryAddressInput) =>
    request<DeliveryAddress>('/api/addresses/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteMyDeliveryAddress: () =>
    request<void>('/api/addresses/me', {
      method: 'DELETE',
    }),

  applyAsOrganization: (payload: {
    organization_name: string
    description?: string
    location?: LocationData | null
    delivery_address?: DeliveryAddressInput | null
  }) =>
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

  getOrganizationWishlists: (status?: WishStatus) => {
    const query = status ? `?status=${encodeURIComponent(status)}` : ''
    return request<Wishlist[]>(`/api/organization/wishlists${query}`)
  },

  getOrganizationWishlistsPaginated: (params: {
    status?: WishStatus
    page?: number
    pageSize?: number
  } = {}) => {
    const qs = new URLSearchParams()
    if (params.status) qs.set('status', params.status)
    if (params.page) qs.set('page', String(params.page))
    if (params.pageSize) qs.set('page_size', String(params.pageSize))
    const query = qs.toString() ? `?${qs.toString()}` : ''
    return request<PaginatedWishlists>(`/api/organization/wishlists/paginated${query}`)
  },

  submitWishlist: (formData: FormData) =>
    request<Wishlist>('/api/organization/wishlists', {
      method: 'POST',
      body: formData,
    }),

  updateOrganizationWish: (wishId: string, formData: FormData) =>
    request<Wishlist>(`/api/organization/wishlists/${wishId}`, {
      method: 'PATCH',
      body: formData,
    }),

  deleteOrganizationWish: (wishId: string) =>
    request<void>(`/api/organization/wishlists/${wishId}`, {
      method: 'DELETE',
    }),

  confirmWishReceived: (wishId: string) =>
    request<Wishlist>(`/api/organization/wishlists/${wishId}/confirm-received`, {
      method: 'POST',
    }),

  markWishNotReceived: (wishId: string) =>
    request<Wishlist>(`/api/organization/wishlists/${wishId}/not-received`, {
      method: 'POST',
    }),

  getAvailableWishes: () => request<PublicWish[]>('/api/wishes/available'),

  getAvailableWishesPaginated: (params: { page?: number; pageSize?: number } = {}) => {
    const qs = new URLSearchParams()
    if (params.page) qs.set('page', String(params.page))
    if (params.pageSize) qs.set('page_size', String(params.pageSize))
    const query = qs.toString() ? `?${qs.toString()}` : ''
    return request<PaginatedPublicWishes>(`/api/wishes/available/paginated${query}`)
  },

  getMyClaimedWishes: () => request<UserClaimedWish[]>('/api/wishes/my-claims'),

  claimWish: (
    wishId: string,
    payload: { expected_delivery_date: string; expected_delivery_time: string },
  ) =>
    request<UserClaimedWish>(`/api/wishes/${wishId}/claim`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createEvent: (payload: {
    name: string
    description?: string
    budget: number
    currency: string
    exchange_date: string
    joining_deadline: string
    location?: LocationData | null
  }) =>
    request<SecretSantaEvent>('/api/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMyEvents: () => request<SecretSantaEvent[]>('/api/events'),

  getEvent: (eventId: string) => request<SecretSantaEvent>(`/api/events/${eventId}`),

  updateLateJoining: (eventId: string, lateJoiningEnabled: boolean) =>
    request<SecretSantaEvent>(`/api/events/${eventId}/late-joining`, {
      method: 'PATCH',
      body: JSON.stringify({ late_joining_enabled: lateJoiningEnabled }),
    }),

  updatePostDrawJoining: (eventId: string, postDrawJoiningEnabled: boolean) =>
    request<SecretSantaEvent>(`/api/events/${eventId}/post-draw-joining`, {
      method: 'PATCH',
      body: JSON.stringify({ post_draw_joining_enabled: postDrawJoiningEnabled }),
    }),

  finalizePostDrawJoin: (eventId: string) =>
    request<RematchResponse>(`/api/events/${eventId}/post-draw-finalize`, {
      method: 'POST',
    }),

  rematchEvent: (
    eventId: string,
    payload: { withdraw_participant_ids?: string[]; include_pending?: boolean } = {},
  ) =>
    request<RematchResponse>(`/api/events/${eventId}/rematch`, {
      method: 'POST',
      body: JSON.stringify({
        withdraw_participant_ids: payload.withdraw_participant_ids ?? [],
        include_pending: payload.include_pending ?? true,
      }),
    }),

  getInvitePreview: (inviteCode: string) =>
    request<EventInvitePreview>(`/api/events/invite/${encodeURIComponent(inviteCode)}`),

  joinEvent: (inviteCode: string) =>
    request<SecretSantaEvent>('/api/events/join', {
      method: 'POST',
      body: JSON.stringify({ invite_code: inviteCode }),
    }),

  leaveEvent: (eventId: string) =>
    request<void>(`/api/events/${eventId}/leave`, {
      method: 'POST',
    }),

  getEventParticipants: (eventId: string) =>
    request<EventParticipant[]>(`/api/events/${eventId}/participants`),

  removeEventParticipant: (eventId: string, participantId: string) =>
    request<RemoveParticipantResponse>(`/api/events/${eventId}/participants/${participantId}`, {
      method: 'DELETE',
    }),

  getMyWishlist: (eventId: string) =>
    request<ParticipantWishlistItem[]>(`/api/events/${eventId}/wishlist`),

  addWishlistItem: (
    eventId: string,
    payload: { item_name: string; description?: string; product_url?: string },
  ) =>
    request<ParticipantWishlistItem>(`/api/events/${eventId}/wishlist`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateWishlistItem: (
    eventId: string,
    itemId: string,
    payload: { item_name?: string; description?: string | null; product_url?: string | null },
  ) =>
    request<ParticipantWishlistItem>(`/api/events/${eventId}/wishlist/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteWishlistItem: (eventId: string, itemId: string) =>
    request<void>(`/api/events/${eventId}/wishlist/${itemId}`, {
      method: 'DELETE',
    }),

  getMyRestrictions: (eventId: string) =>
    request<PairingRestriction[]>(`/api/events/${eventId}/restrictions`),

  addRestriction: (eventId: string, restrictedUserId: string) =>
    request<PairingRestriction>(`/api/events/${eventId}/restrictions`, {
      method: 'POST',
      body: JSON.stringify({ restricted_user_id: restrictedUserId }),
    }),

  deleteRestriction: (eventId: string, restrictionId: string) =>
    request<void>(`/api/events/${eventId}/restrictions/${restrictionId}`, {
      method: 'DELETE',
    }),

  startDraw: (eventId: string) =>
    request<DrawResponse>(`/api/events/${eventId}/draw`, {
      method: 'POST',
    }),

  completeEvent: (eventId: string) =>
    request<SecretSantaEvent>(`/api/events/${eventId}/complete`, {
      method: 'POST',
    }),

  getMyMemoryStatus: (eventId: string) =>
    request<MyMemoryUploadStatus>(`/api/events/${eventId}/memories/my-status`),

  uploadMemoryPhoto: (eventId: string, photoType: MemoryPhotoType, file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return request<MyMemoryUploadStatus>(`/api/events/${eventId}/memories/upload/${photoType}`, {
      method: 'POST',
      body: formData,
    })
  },

  getMemoryReadiness: (eventId: string) =>
    request<OrganizerMemoryReadiness>(`/api/events/${eventId}/memories/readiness`),

  previewEventMemory: (eventId: string) =>
    request<EventMemory>(`/api/events/${eventId}/memories/preview`),

  generateEventMemory: (eventId: string) =>
    request<EventMemory>(`/api/events/${eventId}/memories/generate`, {
      method: 'POST',
    }),

  getEventMemory: (eventId: string) =>
    request<EventMemory>(`/api/events/${eventId}/memories`),

  downloadMemoryZip: async (eventId: string): Promise<{ blob: Blob; filename: string }> => {
    const response = await fetch(`${API_BASE_URL}/api/events/${eventId}/memories/download-zip`, {
      credentials: 'include',
    })
    if (!response.ok) {
      let message = `Unable to download memory archive (${response.status})`
      try {
        const data = await response.json()
        if (typeof data?.detail === 'string') {
          message = data.detail
        }
      } catch {
        // Ignore non-JSON errors
      }
      throw new ApiError(message, response.status)
    }
    const disposition = response.headers.get('Content-Disposition') || ''
    const match = disposition.match(/filename="([^"]+)"/)
    const filename = match?.[1] || 'santasync-memories.zip'
    const blob = await response.blob()
    return { blob, filename }
  },

  getMyAssignment: (eventId: string) =>
    request<MyAssignment>(`/api/events/${eventId}/my-assignment`),
}
