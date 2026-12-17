// Public-domain traditional carol ("We Wish You a Merry Christmas") synthesized
// via Web Audio API so no external copyrighted audio files are needed.

const MELODY_NOTES: Array<{ freq: number; beats: number }> = [
  { freq: 392.0, beats: 1 }, // G4
  { freq: 523.25, beats: 1 }, // C5
  { freq: 523.25, beats: 0.5 }, // C5
  { freq: 587.33, beats: 0.5 }, // D5
  { freq: 523.25, beats: 0.5 }, // C5
  { freq: 493.88, beats: 0.5 }, // B4
  { freq: 440.0, beats: 1 }, // A4
  { freq: 440.0, beats: 1 }, // A4
  { freq: 440.0, beats: 1 }, // A4
  { freq: 587.33, beats: 1 }, // D5
  { freq: 587.33, beats: 0.5 }, // D5
  { freq: 659.25, beats: 0.5 }, // E5
  { freq: 587.33, beats: 0.5 }, // D5
  { freq: 523.25, beats: 0.5 }, // C5
  { freq: 493.88, beats: 1 }, // B4
  { freq: 392.0, beats: 1 }, // G4
  { freq: 392.0, beats: 1 }, // G4
  { freq: 659.25, beats: 1 }, // E5
  { freq: 659.25, beats: 0.5 }, // E5
  { freq: 698.46, beats: 0.5 }, // F5
  { freq: 659.25, beats: 0.5 }, // E5
  { freq: 587.33, beats: 0.5 }, // D5
  { freq: 523.25, beats: 1 }, // C5
  { freq: 440.0, beats: 1 }, // A4
  { freq: 392.0, beats: 0.5 }, // G4
  { freq: 392.0, beats: 0.5 }, // G4
  { freq: 440.0, beats: 1 }, // A4
  { freq: 587.33, beats: 1 }, // D5
  { freq: 493.88, beats: 1 }, // B4
  { freq: 523.25, beats: 2 }, // C5
]

export class ChristmasMusicPlayer {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private timerId: number | null = null
  private noteIndex = 0
  private playing = false
  private muted = false

  isSupported(): boolean {
    return typeof window !== 'undefined' && Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
  }

  private ensureContext() {
    if (this.ctx) return
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    this.ctx = new AudioCtx()
    this.masterGain = this.ctx.createGain()
    this.masterGain.gain.value = this.muted ? 0 : 0.14
    this.masterGain.connect(this.ctx.destination)
  }

  async start() {
    if (!this.isSupported() || this.playing) return
    this.ensureContext()
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume()
    }
    this.playing = true
    this.scheduleNext()
  }

  stop() {
    this.playing = false
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId)
      this.timerId = null
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.14, this.ctx.currentTime, 0.04)
    }
  }

  dispose() {
    this.stop()
    if (this.ctx) {
      void this.ctx.close()
      this.ctx = null
      this.masterGain = null
    }
  }

  private scheduleNext() {
    if (!this.playing || !this.ctx || !this.masterGain) return

    const note = MELODY_NOTES[this.noteIndex % MELODY_NOTES.length]
    this.noteIndex = (this.noteIndex + 1) % MELODY_NOTES.length

    const durationSec = note.beats * 0.44
    const now = this.ctx.currentTime

    const osc = this.ctx.createOscillator()
    const noteGain = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(note.freq, now)

    noteGain.gain.setValueAtTime(0.001, now)
    noteGain.gain.exponentialRampToValueAtTime(0.85, now + 0.03)
    noteGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec * 0.95)

    osc.connect(noteGain)
    noteGain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + durationSec)

    this.timerId = window.setTimeout(() => this.scheduleNext(), durationSec * 1000)
  }
}
