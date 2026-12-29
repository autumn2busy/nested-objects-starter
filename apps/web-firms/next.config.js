/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    // Only private firm workspace and authentication paths; public demo pages are unchanged.
    return ['/login', '/profile/:path*', '/workspace/:path*', '/auth/:path*', '/api/firm-profile'].map(source => ({
      source,
      headers: [
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'Cache-Control', value: 'private, no-store' },
      ],
    }))
  },
  async redirects() {
    const members = 'https://members.nestedobjects.com'
    return [
      { source: '/pricing', destination: '/#possibilities', permanent: false },
      { source: '/services', destination: '/partnerships', permanent: false },
      { source: '/contact', destination: '/partnerships', permanent: false },
      { source: '/post-a-job', destination: '/partnerships', permanent: false },
      // Old bookmarks and cached redirects can still reach these paths.
      ...['/about', '/about-us', '/qualifications'].map(source => ({
        source, destination: members + '/about-us', permanent: false,
      })),
      ...['/job-directory-1', '/hiring-firms'].map(source => ({
        source, destination: members + '/hiring-firms', permanent: false,
      })),
      ...['/news', '/guides'].map(source => ({
        source, destination: members + '/guides', permanent: false,
      })),
    ]
  },
}

module.exports = nextConfig
