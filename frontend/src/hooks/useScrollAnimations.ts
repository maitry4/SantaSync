import { useLayoutEffect, type RefObject } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

/**
 * Scroll-linked choreography for the whole poster.
 * All elements are found through data attributes so section components stay animation-free:
 *   [data-section="hero|giving|choices|footer"]  section wrappers
 *   [data-hero-art], [data-hero-brand]           hero pieces
 *   [data-reveal="left|right|up"]                fade/slide in as they enter
 *   [data-inner]                                 content that recedes as the next layer arrives
 *   [data-footer-logo|tag|tree]                  concluding scene
 */
export function useScrollAnimations(root: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const scope = root.current
    if (!scope) return

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia()

      mm.add(
        {
          motionOk: '(prefers-reduced-motion: no-preference)',
          mobile: '(max-width: 767px)',
        },
        (mq) => {
          const { motionOk, mobile } = mq.conditions as { motionOk: boolean; mobile: boolean }
          if (!motionOk) return // reduced motion: leave everything static & visible

          const q = <T extends Element = HTMLElement>(sel: string) => gsap.utils.toArray<T>(sel, scope)
          const dist = mobile ? 28 : 48

          // ── Hero: gentle intro, then recedes while the giving layer slides over it ──
          gsap.from('[data-hero-art]', { scale: 0.94, opacity: 0, y: 24, duration: 1.1, ease: 'power3.out' })
          gsap.from('[data-hero-brand]', { opacity: 0, y: -12, duration: 0.8, delay: 0.3, ease: 'power2.out' })

          const giving = scope.querySelector('[data-section="giving"]')
          if (giving) {
            gsap
              .timeline({
                scrollTrigger: { trigger: giving, start: 'top bottom', end: 'top 15%', scrub: 0.6 },
              })
              .to('[data-hero-art]', { scale: 0.86, yPercent: -7, opacity: 0.1, ease: 'none' }, 0)
              .to('[data-hero-brand]', { opacity: 0, ease: 'none' }, 0)
          }

          // ── Reveals: scroll-linked fade + drift ──
          q('[data-reveal]').forEach((el) => {
            const dir = el.dataset.reveal
            gsap.fromTo(
              el,
              {
                opacity: 0,
                x: dir === 'left' ? -dist : dir === 'right' ? dist : 0,
                y: dir === 'up' ? dist : dist * 0.4,
                scale: 0.96,
              },
              {
                opacity: 1,
                x: 0,
                y: 0,
                scale: 1,
                ease: 'power1.out',
                scrollTrigger: { trigger: el, start: 'top 94%', end: 'top 62%', scrub: 0.6 },
              },
            )
          })

          // ── Recede: previous layer dims & settles back as the next one arrives ──
          const order = ['giving', 'choices', 'footer']
          q('[data-inner]').forEach((inner) => {
            const section = inner.closest<HTMLElement>('[data-section]')
            const idx = section ? order.indexOf(section.dataset.section ?? '') : -1
            const next = idx >= 0 ? scope.querySelector(`[data-section="${order[idx + 1]}"]`) : null
            if (!next) return
            gsap.to(inner, {
              opacity: 0.45,
              scale: 0.97,
              y: -24,
              ease: 'none',
              scrollTrigger: { trigger: next, start: 'top 85%', end: 'top 20%', scrub: 0.6 },
            })
          })

          // ── Footer: concluding scene, finishes exactly at the bottom of the page ──
          const footer = scope.querySelector('[data-section="footer"]')
          if (footer) {
            gsap
              .timeline({
                defaults: { ease: 'power1.out' },
                scrollTrigger: { trigger: footer, start: 'top 80%', end: 'bottom bottom', scrub: 0.6 },
              })
              .fromTo('[data-footer-logo]', { opacity: 0, scale: 0.85, y: 40 }, { opacity: 1, scale: 1, y: 0, duration: 3 }, 0)
              .fromTo('[data-footer-tag]', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 2, stagger: 0.2 }, 1)
              .fromTo('[data-footer-tree]', { opacity: 0, yPercent: 35 }, { opacity: 1, yPercent: 0, duration: 3, stagger: 0.25 }, 0.8)
          }
        },
      )
    }, scope)

    // Images change page height as they load — keep trigger positions accurate.
    const refresh = () => ScrollTrigger.refresh()
    window.addEventListener('load', refresh)

    return () => {
      window.removeEventListener('load', refresh)
      ctx.revert()
    }
  }, [root])
}
