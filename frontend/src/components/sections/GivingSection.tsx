import { img } from '../../lib/assets'
import TornEdge from '../ui/TornEdge'
import { Burst, DecorativeStar, Heart, Underline } from '../ui/DecorativeStar'

const LAYER_A = '#f5e9d5'
const LAYER_B = '#f2e3cb'

export default function GivingSection() {
  return (
    <section data-section="giving" aria-label="The joy of giving" className="relative z-10">
      {/* Taking gifts is fun */}
      <div className="relative" style={{ background: LAYER_A }}>
        <TornEdge color={LAYER_A} seed={3} />
        <DecorativeStar className="absolute left-[4%] top-[18%]" />
        <div className="mx-auto grid max-w-6xl grid-cols-[1.1fr_1fr] items-center gap-3 px-5 pb-10 pt-8 md:gap-10 md:px-12 md:pb-16 md:pt-14">
          <div data-reveal="left" className="md:pl-10">
            <h2 className="heading-xl text-cocoa">
              Taking gifts
              <br />
              is <span className="text-xmasred">fun</span>, right?
            </h2>
            <Underline className="mt-2 w-3/4 md:mt-4" />
          </div>
          <div data-reveal="right" className="relative">
            <img src={img('gifts')} alt="A stack of wrapped Christmas gifts" loading="lazy" className="h-auto w-full" />
          </div>
        </div>
        <DecorativeStar className="absolute -bottom-3 left-[7%] z-10" color="#c8302b" />
      </div>

      {/* Giving is even more */}
      <div className="relative" style={{ background: LAYER_B }}>
        <TornEdge color={LAYER_B} seed={8} />
        <DecorativeStar className="absolute right-[5%] top-[10%]" />
        <div
          data-inner
          className="mx-auto grid max-w-6xl grid-cols-[1.05fr_1fr] items-center gap-2 px-4 pb-12 pt-10 md:gap-8 md:px-10 md:pb-20 md:pt-16"
        >
          <div data-reveal="left" className="relative -ml-2 md:-ml-6">
            <Heart className="absolute left-[40%] top-0 -translate-y-3" />
            <img src={img('santa')} alt="Santa smiling and hugging a wrapped Christmas present" loading="lazy" className="h-auto w-full" />
          </div>
          <div data-reveal="right" className="relative md:pl-4">
            <Burst className="absolute -left-2 -top-8 md:-left-6 md:-top-10" />
            <h2 className="heading-xl text-cocoa">
              <span className="text-xmasred">Giving</span> is
              <br />
              even more.
            </h2>
            <Underline className="mt-2 w-2/3 md:mt-4" />
          </div>
        </div>
        <DecorativeStar className="absolute bottom-[8%] left-[4%]" />
      </div>
    </section>
  )
}
