import { API_BASE_URL, type MemoryCard } from '../../lib/api'
import './RevealCard.css'

interface RevealCardProps {
  eventName: string
  card: MemoryCard
  className?: string
}

export default function RevealCard({ eventName, card, className = '' }: RevealCardProps) {
  return (
    <article
      className={`reveal-card font-display ${className}`.trim()}
      aria-label={`Memory card for ${card.recipient_name}`}
    >
      <header className="reveal-card__header">
        <p className="reveal-card__eyebrow">Secret Santa Memory</p>
        <h3 className="reveal-card__event-title">{eventName}</h3>
      </header>

      <div className="reveal-card__people">
        <div className="reveal-card__person">
          <div className="reveal-card__avatar-wrap">
            <img
              src={`${API_BASE_URL}${card.recipient_photo_url}`}
              alt={`${card.recipient_name} (Recipient)`}
              className="reveal-card__avatar"
            />
          </div>
          <span className="reveal-card__role">Received By</span>
          <span className="reveal-card__name">{card.recipient_name}</span>
        </div>

        <div className="reveal-card__person">
          <div className="reveal-card__avatar-wrap">
            <img
              src={`${API_BASE_URL}${card.santa_photo_url}`}
              alt={`${card.santa_name} (Secret Santa)`}
              className="reveal-card__avatar"
            />
          </div>
          <span className="reveal-card__role">Secret Santa</span>
          <span className="reveal-card__name">{card.santa_name}</span>
        </div>
      </div>

      <div className="reveal-card__gift-section">
        <p className="reveal-card__gift-label">Gift Received</p>
        <div className="reveal-card__gift-frame">
          <img
            src={`${API_BASE_URL}${card.gift_photo_url}`}
            alt={`Gift received by ${card.recipient_name}`}
            className="reveal-card__gift-img"
          />
        </div>
      </div>

      <footer className="reveal-card__footer">SantaSync · Christmas Memories</footer>
    </article>
  )
}
