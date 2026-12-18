import { useCallback, useEffect, useState, type ChangeEvent } from 'react'
import {
  API_BASE_URL,
  api,
  ApiError,
  type EventMemory,
  type MemoryCard,
  type MemoryPhotoType,
  type MyMemoryUploadStatus,
  type OrganizerMemoryReadiness,
  type SecretSantaEvent,
} from '../../lib/api'
import { downloadCardAsPng, triggerDownload } from '../../lib/memoryExport'
import MemorySlideshow from './MemorySlideshow'
import RevealCard from './RevealCard'

interface SantaSyncMemoriesSectionProps {
  event: SecretSantaEvent
  onMemoryGenerated?: () => void
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_BYTES = 5 * 1024 * 1024

export default function SantaSyncMemoriesSection({
  event,
  onMemoryGenerated,
}: SantaSyncMemoriesSectionProps) {
  const [myStatus, setMyStatus] = useState<MyMemoryUploadStatus | null>(null)
  const [readiness, setReadiness] = useState<OrganizerMemoryReadiness | null>(null)
  const [memory, setMemory] = useState<EventMemory | null>(null)

  const [loading, setLoading] = useState(true)
  const [uploadingType, setUploadingType] = useState<MemoryPhotoType | null>(null)
  const [generating, setGenerating] = useState(false)
  const [confirmGenerateOpen, setConfirmGenerateOpen] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [downloadingAll, setDownloadingAll] = useState(false)
  const [cacheBust, setCacheBust] = useState(0)

  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadMemoriesState = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const statusData = await api.getMyMemoryStatus(event.id)
      setMyStatus(statusData)

      if (event.is_host) {
        const readinessData = await api.getMemoryReadiness(event.id)
        setReadiness(readinessData)
      }

      if (statusData.memory_generated) {
        const memData = await api.getEventMemory(event.id)
        setMemory(memData)
      } else {
        setMemory(null)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load SantaSync Memories.')
    } finally {
      setLoading(false)
    }
  }, [event.id, event.is_host])

  useEffect(() => {
    void loadMemoriesState()
  }, [loadMemoriesState])

  const handleFileUpload = async (photoType: MemoryPhotoType, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setError(null)
    setMsg(null)

    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Unsupported file format. Please upload a JPG, JPEG, PNG, or WebP image.')
      return
    }
    if (file.size > MAX_BYTES) {
      setError('Image exceeds the 5.0 MB size limit.')
      return
    }

    setUploadingType(photoType)
    try {
      const updated = await api.uploadMemoryPhoto(event.id, photoType, file)
      setMyStatus(updated)
      setCacheBust((v) => v + 1)
      setMsg(
        photoType === 'self'
          ? 'Your photo has been uploaded!'
          : 'Your gift photo has been uploaded!',
      )
      if (event.is_host) {
        const readinessData = await api.getMemoryReadiness(event.id)
        setReadiness(readinessData)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to upload photo.')
    } finally {
      setUploadingType(null)
    }
  }

  const handlePreview = async () => {
    setError(null)
    setMsg(null)
    try {
      const preview = await api.previewEventMemory(event.id)
      setMemory(preview)
      setMsg('Preview loaded! Review the reveal cards below before generating.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load preview.')
    }
  }

  const handleGenerate = async () => {
    setGenerating(true)
    setError(null)
    setMsg(null)
    try {
      const generated = await api.generateEventMemory(event.id)
      setMemory(generated)
      setConfirmGenerateOpen(false)
      setMsg('SantaSync Memory has been generated for all event participants!')
      await loadMemoriesState()
      onMemoryGenerated?.()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to generate event memory.')
      setConfirmGenerateOpen(false)
    } finally {
      setGenerating(false)
    }
  }

  const handleDownloadOne = async (card: MemoryCard) => {
    setDownloadingId(card.assignment_id)
    setError(null)
    try {
      await downloadCardAsPng(event.name, card)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download PNG card.')
    } finally {
      setDownloadingId(null)
    }
  }

  const handleDownloadAll = async () => {
    if (!memory) return
    setDownloadingAll(true)
    setError(null)
    setMsg(null)
    try {
      const { blob, filename } = await api.downloadMemoryZip(event.id)
      triggerDownload(blob, filename)
      setMsg(`Downloaded all memory cards as ${filename}.`)
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to download cards ZIP.',
      )
    } finally {
      setDownloadingAll(false)
    }
  }

  return (
    <section
      aria-labelledby="memories-heading"
      className="rounded-3xl bg-cream p-6 shadow-md md:p-8"
      style={{ boxShadow: '0 8px 18px rgba(90, 50, 30, 0.14)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-wider text-xmasred">
            Private Event Keepsake
          </p>
          <h2 id="memories-heading" className="mt-1 font-display text-2xl font-bold text-cocoa">
            SantaSync Memories
          </h2>
          <p className="mt-1 text-sm text-cocoa/80">
            Upload a photo of yourself and the gift you received. These photos are private to{' '}
            <strong>{event.name}</strong> and will be included in the event memory visible only to
            active participants of this event.
          </p>
        </div>

        {myStatus?.memory_generated && (
          <span className="rounded-full bg-emerald-100 px-3.5 py-1 font-display text-xs font-bold uppercase text-emerald-800">
            Memory Generated
          </span>
        )}
      </div>

      {msg && (
        <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
          {msg}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-2xl border border-xmasred/40 bg-xmasred/10 px-4 py-3 text-sm font-bold text-xmasdeep">
          {error}
        </div>
      )}

      {loading ? (
        <p className="mt-5 text-sm text-cocoa/75">Loading SantaSync Memories...</p>
      ) : (
        <div className="mt-6 space-y-8">
          {/* 1. Participant Photo Uploads */}
          {myStatus && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {(
                [
                  {
                    type: 'self' as const,
                    title: '1. Your Photo',
                    desc: 'A festive portrait or selfie of you.',
                    hasPhoto: myStatus.has_self_photo,
                    url: myStatus.self_photo_url,
                  },
                  {
                    type: 'gift' as const,
                    title: '2. Gift You Received',
                    desc: 'A clear photo of the Secret Santa gift you received.',
                    hasPhoto: myStatus.has_gift_photo,
                    url: myStatus.gift_photo_url,
                  },
                ] as const
              ).map((slot) => (
                <div
                  key={slot.type}
                  className="flex flex-col justify-between rounded-2xl border border-cocoa/15 bg-white/85 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-cocoa">{slot.title}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-display text-xs font-bold ${
                          slot.hasPhoto
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-gold/25 text-cocoa'
                        }`}
                      >
                        {slot.hasPhoto ? 'Uploaded' : 'Pending'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-cocoa/75">{slot.desc}</p>

                    {slot.url && (
                      <div className="mt-3 overflow-hidden rounded-xl border border-cocoa/10 bg-parchment/50">
                        <img
                          src={`${API_BASE_URL}${slot.url}?v=${cacheBust}`}
                          alt={slot.title}
                          className="h-44 w-full object-cover"
                        />
                      </div>
                    )}
                  </div>

                  {!myStatus.memory_generated && (
                    <div className="mt-4">
                      <label className="inline-flex cursor-pointer items-center rounded-full border border-xmasred/40 bg-cream px-4 py-1.5 font-display text-xs font-bold text-xmasred hover:bg-xmasred hover:text-cream">
                        {uploadingType === slot.type
                          ? 'Uploading...'
                          : slot.hasPhoto
                            ? 'Replace Photo'
                            : 'Upload Photo'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={uploadingType !== null}
                          onChange={(e) => void handleFileUpload(slot.type, e)}
                          className="sr-only"
                        />
                      </label>
                      <p className="mt-1 text-[11px] text-cocoa/60">JPG, PNG, or WebP · Max 5 MB</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 2. Organizer Readiness & Generation */}
          {event.is_host && readiness && !readiness.memory_generated && (
            <div className="rounded-2xl border border-cocoa/15 bg-parchment/60 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-cocoa">
                    Organizer Memory Controls
                  </h3>
                  <p className="mt-0.5 text-sm text-cocoa/80">
                    {readiness.completed_uploads_count} of {readiness.total_active_participants}{' '}
                    active participants uploaded both photos ({readiness.pending_uploads_count}{' '}
                    pending).
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 font-display text-xs font-bold uppercase ${
                    readiness.ready_to_generate
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-gold/25 text-cocoa'
                  }`}
                >
                  {readiness.ready_to_generate ? 'Ready to Generate' : 'Waiting for Uploads'}
                </span>
              </div>

              <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {readiness.participants.map((p) => (
                  <li
                    key={p.participant_id}
                    className="flex items-center justify-between rounded-xl border border-cocoa/10 bg-white/80 px-3 py-2 text-xs"
                  >
                    <span className="font-display font-bold text-cocoa">{p.name}</span>
                    <span
                      className={
                        p.uploads_complete ? 'font-bold text-emerald-700' : 'text-cocoa/65'
                      }
                    >
                      {p.uploads_complete
                        ? 'Both uploaded'
                        : `${p.has_self_photo ? 'Photo ✓' : 'Photo ✗'} · ${
                            p.has_gift_photo ? 'Gift ✓' : 'Gift ✗'
                          }`}
                    </span>
                  </li>
                ))}
              </ul>

              {readiness.ready_to_generate && (
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handlePreview()}
                    className="rounded-full border-2 border-xmasred bg-cream px-5 py-2 font-display text-xs font-bold text-xmasred hover:bg-xmasred hover:text-cream"
                  >
                    Preview Memory
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmGenerateOpen(true)}
                    className="pill-btn text-xs"
                  >
                    Generate Event Memory
                  </button>
                </div>
              )}

              {confirmGenerateOpen && (
                <div className="mt-4 rounded-2xl border-2 border-xmasred bg-white p-4">
                  <h4 className="font-display text-base font-bold text-xmasred">
                    Confirm Event Memory Generation
                  </h4>
                  <p className="mt-1 text-xs text-cocoa/85">
                    This generates the complete event memory once for all{' '}
                    <strong>{readiness.total_active_participants}</strong> active participants and
                    locks photo uploads. Existing Secret Santa assignments remain unchanged.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => void handleGenerate()}
                      className="rounded-full bg-xmasred px-4 py-1.5 font-display text-xs font-bold text-cream disabled:opacity-60"
                    >
                      {generating ? 'Generating...' : 'Confirm & Generate'}
                    </button>
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => setConfirmGenerateOpen(false)}
                      className="rounded-full border border-cocoa/20 px-4 py-1.5 font-display text-xs font-bold text-cocoa"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. Waiting state for non-host participants */}
          {!event.is_host && !myStatus?.memory_generated && (
            <div className="rounded-2xl border border-cocoa/10 bg-parchment/60 p-4 text-sm text-cocoa/80">
              {myStatus?.uploads_complete
                ? 'Your photos are uploaded! Once everyone finishes uploading and the organizer generates the event memory, it will appear right here.'
                : 'Upload both photos above to be included in your group’s Christmas memory.'}
            </div>
          )}

          {/* 4. Generated Memory (or Organizer Preview) */}
          {memory && (
            <div className="space-y-8 border-t border-cocoa/10 pt-6">
              {memory.is_preview && (
                <div className="rounded-2xl border border-gold bg-gold/15 px-4 py-3 text-sm font-bold text-cocoa">
                  Organizer Preview — Participants cannot see this until you click Generate Event
                  Memory.
                </div>
              )}

              <MemorySlideshow eventName={memory.event_name} cards={memory.cards} />

              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-bold text-cocoa">
                      All Reveal Cards ({memory.cards.length})
                    </h3>
                    <p className="text-xs text-cocoa/75">
                      Download individual 1080×1920 portrait PNG cards or all cards together in one ZIP.
                    </p>
                  </div>

                  {!memory.is_preview && (
                    <button
                      type="button"
                      disabled={downloadingAll}
                      onClick={() => void handleDownloadAll()}
                      className="pill-btn text-xs disabled:opacity-60"
                    >
                      {downloadingAll ? 'Preparing ZIP...' : 'Download All Cards (ZIP)'}
                    </button>
                  )}
                </div>

                <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {memory.cards.map((card) => (
                    <div key={card.assignment_id} className="flex flex-col items-center gap-3">
                      <RevealCard eventName={memory.event_name} card={card} />
                      {!memory.is_preview && (
                        <button
                          type="button"
                          disabled={downloadingId === card.assignment_id}
                          onClick={() => void handleDownloadOne(card)}
                          className="rounded-full border border-xmasred/40 bg-white px-4 py-1.5 font-display text-xs font-bold text-xmasred hover:bg-xmasred hover:text-cream disabled:opacity-50"
                        >
                          {downloadingId === card.assignment_id
                            ? 'Exporting PNG...'
                            : `Download ${card.recipient_name}'s Card (PNG)`}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
