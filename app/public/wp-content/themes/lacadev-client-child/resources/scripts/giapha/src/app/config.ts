import { getAppConfig } from '@/lib/config'

const config = {
  get siteName() {
    return getAppConfig().siteName
  },
  get shortName() {
    return getAppConfig().siteName
  },
  get siteUrl() {
    return getAppConfig().homeUrl
  },
  get homeUrl() {
    return getAppConfig().homeUrl
  },
  exampleEmail: '',
  examplePassword: '',
  demoDomain: ''
}

export default config
