import { img } from '../../lib/assets'
import TornEdge from '../ui/TornEdge'
import { Burst, DecorativeStar, Heart, Underline } from '../ui/DecorativeStar'

const LAYER_D = '#f5e8d3'
const RED = '#c8302b'

export default function FooterSection() {
  return (
    <footer data-section="footer" className="relative z-10 overflow-hidden" style={{ background: LAYER_D }}>
      <TornEdge color={LAYER_D} seed={21} />
      <DecorativeStar className="absolute left-[4%] top-[8%]" />
      <DecorativeStar className="absolute right-[4%] top-[8%]" color={RED} />

      <div className="relative mx-auto flex max-w-5xl flex-col items-center px-5 pb-52 pt-14 text-center sm:pb-56 md:pb-72 md:pt-20">
        <div className="relative w-full max-w-[44rem]">
          <Burst className="absolute -left-1 top-1/4 hidden sm:block md:-left-14" />
          <Burst className="absolute -right-1 top-1/4 hidden -scale-x-100 sm:block md:-right-14" />
          <img data-footer-logo src={img('logo')} alt="SantaSync" loading="lazy" className="mx-auto h-auto w-[88%] sm:w-full" />
        </div>
        <p data-footer-tag className="mt-3 font-hand text-2xl text-cocoa md:mt-5 md:text-4xl">
          just gifts. no chaos.
        </p>
        <div data-footer-tag className="mt-1 w-48 md:w-72">
          <Underline />
        </div>
      </div>

      <img
        data-footer-tree
        src={img('treeLeft')}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="pointer-events-none absolute bottom-5 left-0 z-10 h-auto w-[36vw] max-w-[340px] md:bottom-8"
      />
      <img
        data-footer-tree
        src={img('treeRight')}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="pointer-events-none absolute bottom-5 right-0 z-10 h-auto w-[34vw] max-w-[320px] md:bottom-8"
      />

      {/* red torn-paper bottom edge */}
      <div className="absolute inset-x-0 bottom-0 z-20 h-12 md:h-20" style={{ background: RED }}>
        <TornEdge color={RED} seed={30} />
        <Heart className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/3" color="#f8efdf" />
      </div>
    </footer>
  )
}
