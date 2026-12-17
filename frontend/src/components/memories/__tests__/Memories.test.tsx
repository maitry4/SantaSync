import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import MemorySlideshow from '../MemorySlideshow'
import RevealCard from '../RevealCard'
import type { MemoryCard } from '../../../lib/api'

const SAMPLE_CARDS: MemoryCard[] = [
  {
    assignment_id: 'assign-1',
    recipient_participant_id: 'part-bob',
    recipient_name: 'Bob',
    santa_participant_id: 'part-alice',
    santa_name: 'Alice',
    recipient_photo_url: '/api/events/ev-1/memories/photos/part-bob/self',
    santa_photo_url: '/api/events/ev-1/memories/photos/part-alice/self',
    gift_photo_url: '/api/events/ev-1/memories/photos/part-bob/gift',
  },
  {
    assignment_id: 'assign-2',
    recipient_participant_id: 'part-alice',
    recipient_name: 'Alice',
    santa_participant_id: 'part-bob',
    santa_name: 'Bob',
    recipient_photo_url: '/api/events/ev-1/memories/photos/part-alice/self',
    santa_photo_url: '/api/events/ev-1/memories/photos/part-bob/self',
    gift_photo_url: '/api/events/ev-1/memories/photos/part-alice/gift',
  },
]

describe('SantaSync Memories UI', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders RevealCard with recipient, Secret Santa, gift photo, and event branding', () => {
    render(<RevealCard eventName="Winter Squad 2026" card={SAMPLE_CARDS[0]} />)

    expect(screen.getByText('Winter Squad 2026')).toBeInTheDocument()
    expect(screen.getByText('Received By')).toBeInTheDocument()
    expect(screen.getByText('Bob')).toBeInTheDocument()
    expect(screen.getByText('Secret Santa')).toBeInTheDocument()
    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('Gift Received')).toBeInTheDocument()
    expect(screen.getByText(/SantaSync/i)).toBeInTheDocument()
    expect(screen.getAllByRole('img')).toHaveLength(3)
  })

  it('navigates through MemorySlideshow opening, cards, closing, and mute toggle', () => {
    render(<MemorySlideshow eventName="Winter Squad 2026" cards={SAMPLE_CARDS} />)

    expect(screen.getByText('Opening Screen')).toBeInTheDocument()
    expect(screen.getByText('Winter Squad 2026')).toBeInTheDocument()

    // Move to Card 1
    fireEvent.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Reveal Card 1 of 2')).toBeInTheDocument()
    expect(screen.getByText('Bob')).toBeInTheDocument()

    // Move to Card 2
    fireEvent.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Reveal Card 2 of 2')).toBeInTheDocument()

    // Move to Closing Screen
    fireEvent.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByText('Closing Message')).toBeInTheDocument()
    expect(screen.getByText(/thank you for celebrating together/i)).toBeInTheDocument()

    // Toggle music mute
    const muteBtn = screen.getByRole('button', { name: /mute music/i })
    fireEvent.click(muteBtn)
    expect(screen.getByRole('button', { name: /unmute music/i })).toBeInTheDocument()
  })
})
