import { getAppConfig } from '@/lib/config'
import AboutContent from '@/components/AboutContent'

export default function AboutPage() {
  const appConfig = getAppConfig()
  return (
    <AboutContent
      siteName={appConfig.siteName}
      contactEmail={appConfig.contactEmail}
      contactPhone={appConfig.contactPhone}
    />
  )
}
