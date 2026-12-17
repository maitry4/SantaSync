import { img } from '../../lib/assets'
import TornEdge from '../ui/TornEdge'
import GiftCard from '../ui/GiftCard'
import { Burst, DecorativeStar } from '../ui/DecorativeStar'

const LAYER_C = '#f4e6cf'

export default function ChoicesSection() {
  return (
    <section data-section="choices" aria-labelledby="choices-title" className="relative z-10" style={{ background: LAYER_C }}>
      <TornEdge color={LAYER_C} seed={14} />
      <DecorativeStar className="absolute right-[4%] top-[4%]" />
      <div data-inner className="mx-auto max-w-5xl px-5 pb-14 pt-10 md:px-10 md:pb-20 md:pt-14">
        <div data-reveal="up" className="relative mb-8 flex items-center justify-center gap-2 text-center md:mb-12 md:gap-6">
          <Burst className="hidden shrink-0 sm:block" />
          <h2 id="choices-title" className="text-[clamp(1.5rem,4.2vw,2.75rem)] leading-tight text-cocoa">
            Choose your kind of Santa:
          </h2>
          <Burst className="hidden shrink-0 -scale-x-100 sm:block" />
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-10">
          <GiftCard
            image={img('friends')}
            imageAlt="Three friends in cosy Christmas sweaters, one wearing a Santa hat"
            title="Host / Join Secret Santa with your friends."
            ctaLabel="Get Started"
            href="#get-started"
            tilt={-1}
            variant="a"
          />
          <GiftCard
            image={img('teddy')}
            imageAlt="A teddy bear peeking over a wrapped present"
            title="Become an Orphan’s Secret Santa."
            ctaLabel="Give a Gift"
            href="#give-a-gift"
            tilt={1}
            variant="b"
          />
        </div>
      </div>
    </section>
  )
}
