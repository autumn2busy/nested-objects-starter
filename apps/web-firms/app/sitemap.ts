import type { MetadataRoute } from 'next'

const origin = 'https://firms.nestedobjects.com'

export default function sitemap(): MetadataRoute.Sitemap {
  // The sample directory, profiles, and resumes are for the walkthrough only.
  return ['/', '/partnerships', '/dashboard'].map(path => ({ url: origin + path }))
}
