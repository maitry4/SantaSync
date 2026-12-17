import { useEffect, useRef, useState } from 'react'
import type { MemoryCard } from '../../lib/api'
import { ChristmasMusicPlayer } from '../../lib/christmasMusic'
import RevealCard from './RevealCard'

interface MemorySlideshowProps {
  eventName: string
  cards: MemoryCard[]
}

const SLIDE_INTERVAL_MS = 5000

export default function MemorySlideshow({ eventName, cards }: MemorySlideshowProps) {
  // Slide 0 = Opening, 1..cards.length = Reveal Cards, cards.length + 1 = Closing
  const totalSlides = cards.length + 2
  const [slideIndex, setSlideIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const playerRef = useRef<ChristmasMusicPlayer | null>(null)

  useEffect(() => {
    const player = new ChristmasMusicPlayer()
    playerRef.current = player
    return () => {
      player.dispose()
      playerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!isPlaying) return
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => {
        if (prev >= totalSlides - 1) {
          setIsPlaying(false)
          playerRef.current?.stop()
          return prev
        }
        return prev + 1
      })
    }, SLIDE_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isPlaying, totalSlides])

  const handleTogglePlay = async () => {
    if (isPlaying) {
      setIsPlaying(false)
      playerRef.current?.stop()
      return
    }
    if (slideIndex >= totalSlides - 1) {
      setSlideIndex(0)
    }
    setIsPlaying(true)
    if (!isMuted) {
      await playerRef.current?.start()
    }
  }

  const handleToggleMute = async () => {
    const nextMuted = !isMuted
    setIsMuted(nextMuted)
    playerRef.current?.setMuted(nextMuted)
    if (!nextMuted && isPlaying) {
      await playerRef.current?.start()
    }
  }

  const handlePrev = () => {
    setSlideIndex((prev) => Math.max(0, prev - 1))
  }

  const handleNext = () => {
    setSlideIndex((prev) => Math.min(totalSlides - 1, prev + 1))
  }

  const isOpening = slideIndex === 0
  const isClosing = slideIndex === totalSlides - 1
  const activeCard = !isOpening && !isClosing ? cards[slideIndex - 1] : null

  return (
    <div className="rounded-3xl border border-cocoa/15 bg-parchment/70 p-5 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-wider text-xmasred">
            Christmas Memory Slideshow
          </p>
          <p className="text-sm text-cocoa/80">
            {isOpening
              ? 'Opening Screen'
              : isClosing
                ? 'Closing Message'
                : `Reveal Card ${slideIndex} of ${cards.length}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            disabled={slideIndex === 0}
            className="rounded-full border border-cocoa/20 bg-white px-3.5 py-1.5 font-display text-xs font-bold text-cocoa hover:border-xmasred disabled:opacity-40"
          >
            ← Prev
          </button>
          <button
            type="button"
            onClick={() => void handleTogglePlay()}
            className="rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream hover:bg-xmasdeep"
          >
            {isPlaying ? 'Pause' : slideIndex >= totalSlides - 1 ? 'Replay' : 'Play Slideshow'}
          </button>
          <button
            type="button"
            onClick={handleNext}
            disabled={slideIndex >= totalSlides - 1}
            className="rounded-full border border-cocoa/20 bg-white px-3.5 py-1.5 font-display text-xs font-bold text-cocoa hover:border-xmasred disabled:opacity-40"
          >
            Next →
          </button>
          <button
            type="button"
            onClick={() => void handleToggleMute()}
            className="rounded-full border border-cocoa/20 bg-cream px-3.5 py-1.5 font-display text-xs font-bold text-cocoa hover:border-xmasred"
          >
            {isMuted ? 'Unmute Music' : 'Mute Music'}
          </button>
        </div>
      </div>

      {/* Stage */}
      <div className="mt-6 flex min-h-[480px] items-center justify-center">
        {isOpening && (
          <div
            key="opening"
            className="reveal-card font-display items-center justify-center text-center transition-all duration-500"
          >
            <div className="my-auto space-y-4 px-4">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-xmasred">
                SantaSync Presents
              </p>
              <h3 className="text-3xl font-bold text-cocoa">{eventName}</h3>
              <p className="font-hand text-xl text-cocoa/80">
                A festive look back at who gifted whom this Christmas.
              </p>
              <button
                type="button"
                onClick={() => void handleTogglePlay()}
                className="pill-btn mt-4 text-sm"
              >
                Start Slideshow →
              </button>
            </div>
          </div>
        )}

        {activeCard && (
          <div key={activeCard.assignment_id} className="w-full flex justify-center transition-all duration-500">
            <RevealCard eventName={eventName} card={activeCard} />
          </div>
        )}

        {isClosing && (
          <div
            key="closing"
            className="reveal-card font-display items-center justify-center text-center transition-all duration-500"
          >
            <div className="my-auto space-y-4 px-4">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-xmasred">
                Merry Christmas
              </p>
              <h3 className="text-3xl font-bold text-cocoa">Thank You for Celebrating Together!</h3>
              <p className="font-hand text-xl text-cocoa/80">
                Download your favourite cards below to keep this {eventName} memory forever.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSlideIndex(0)
                  setIsPlaying(false)
                  playerRef.current?.stop()
                }}
                className="rounded-full border-2 border-xmasred bg-cream px-5 py-2 font-display text-sm font-bold text-xmasred hover:bg-xmasred hover:text-cream"
              >
                Back to Opening
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
