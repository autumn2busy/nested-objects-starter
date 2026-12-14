import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  if (process.env.VERCEL_ENV !== 'production') {
    return { rules: [{ userAgent: '*', disallow: '/' }] }
  }

  // Crawlers must be able to read the noindex instructions on fictional samples.
  return {
    rules: [{ userAgent: '*', allow: '/' }],
    sitemap: 'https://firms.nestedobjects.com/sitemap.xml',
  }
}
