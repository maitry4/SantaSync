import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import DeliveryAddressForm, { EMPTY_DELIVERY_ADDRESS } from '../../components/ui/DeliveryAddressForm'
import SantaSyncMemoriesSection from '../../components/memories/SantaSyncMemoriesSection'
import { api, type SecretSantaEvent } from '../../lib/api'
import LoginPage from '../LoginPage'

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    application: null,
    loading: false,
    sessionMessage: null,
    clearSessionMessage: vi.fn(),
    loginWithDev: vi.fn(),
    logout: vi.fn(),
    refreshMe: vi.fn(),
  }),
  getDashboardPathForRole: () => '/dashboard',
}))

describe('UX Simplification UI', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('renders clean LoginPage without removed tagline or seeded account list', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )

    const googleBtn = screen.getByRole('button', { name: /continue with google/i })
    expect(googleBtn).toBeInTheDocument()
    expect(
      screen.queryByText(/one-click google sign-in — no passwords to remember\./i),
    ).not.toBeInTheDocument()

    fireEvent.click(googleBtn)
    expect(screen.getByLabelText(/^name$/i)).toHaveValue('')
    expect(screen.getByLabelText(/^email$/i)).toHaveValue('')
    expect(screen.queryByText(/doraemon/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/palna/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/quick test identities/i)).not.toBeInTheDocument()
  })

  it('renders simplified 3-field DeliveryAddressForm without Google location search', () => {
    render(
      <DeliveryAddressForm
        idPrefix="test-addr"
        variant="organization"
        value={EMPTY_DELIVERY_ADDRESS}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByLabelText(/detailed address/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/phone number/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('renders Download All Cards (ZIP) in SantaSyncMemoriesSection and invokes zip endpoint', async () => {
    vi.spyOn(api, 'getMyMemoryStatus').mockResolvedValue({
      event_id: 'ev-1',
      event_status: 'completed',
      memory_generated: true,
      memory_generated_at: '2026-12-18T10:00:00Z',
      has_self_photo: true,
      has_gift_photo: true,
      self_photo_url: '/api/events/ev-1/memories/photos/p1/self',
      gift_photo_url: '/api/events/ev-1/memories/photos/p1/gift',
      uploads_complete: true,
    })
    vi.spyOn(api, 'getEventMemory').mockResolvedValue({
      event_id: 'ev-1',
      event_name: 'Winter Squad 2026',
      generated_at: '2026-12-18T10:00:00Z',
      is_preview: false,
      cards: [
        {
          assignment_id: 'a-1',
          recipient_participant_id: 'p-2',
          recipient_name: 'Bob',
          santa_participant_id: 'p-1',
          santa_name: 'Alice',
          recipient_photo_url: '/api/events/ev-1/memories/photos/p-2/self',
          santa_photo_url: '/api/events/ev-1/memories/photos/p-1/self',
          gift_photo_url: '/api/events/ev-1/memories/photos/p-2/gift',
        },
      ],
    })
    const zipSpy = vi.spyOn(api, 'downloadMemoryZip').mockResolvedValue({
      blob: new Blob(['zip'], { type: 'application/zip' }),
      filename: 'winter-squad-2026-memories.zip',
    })
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => 'blob:mock')
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock')
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn()
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    }

    const event: SecretSantaEvent = {
      id: 'ev-1',
      host_user_id: 'u-1',
      host_name: 'Alice',
      name: 'Winter Squad 2026',
      description: null,
      budget: 1000,
      currency: 'INR',
      exchange_date: '2026-12-25',
      joining_deadline: '2026-12-20',
      location: null,
      invite_code: 'ABC1234567',
      late_joining_enabled: false,
      status: 'completed',
      memory_generated: true,
      memory_generated_at: '2026-12-18T10:00:00Z',
      participant_count: 3,
      is_host: false,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-18T10:00:00Z',
    }

    render(<SantaSyncMemoriesSection event={event} />)

    const zipBtn = await screen.findByRole('button', { name: /download all cards \(zip\)/i })
    expect(zipBtn).toBeInTheDocument()
    fireEvent.click(zipBtn)

    await waitFor(() => {
      expect(zipSpy).toHaveBeenCalledWith('ev-1')
    })
    expect(
      await screen.findByText(/downloaded all memory cards as winter-squad-2026-memories\.zip/i),
    ).toBeInTheDocument()
  })
})
