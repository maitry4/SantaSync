import ScrollExperience from '../components/animations/ScrollExperience'
import HeroSection from '../components/sections/HeroSection'
import GivingSection from '../components/sections/GivingSection'
import ChoicesSection from '../components/sections/ChoicesSection'
import FooterSection from '../components/sections/FooterSection'

export default function LandingPage() {
  return (
    <ScrollExperience>
      <HeroSection />
      <GivingSection />
      <ChoicesSection />
      <FooterSection />
    </ScrollExperience>
  )
}
