const parentDomain = (host: string) => host.split('.').slice(1).join('.')

// One build serves the admin panel on several domains. Each should call the API host that sits
// under the same parent domain as the page (admin.example.com -> api.example.com): the
// refresh-token cookie is then first-party, which browsers that block third-party cookies require.
// The hosts are listed in VITE_API_BASE_URLS (comma-separated); with no match, VITE_API_BASE_URL
// is used.
const resolveApiBaseUrl = (): string => {
  const fallback = import.meta.env.VITE_API_BASE_URL as string
  if (typeof window === 'undefined') return fallback

  const pageParent = parentDomain(window.location.hostname)
  if (!pageParent) return fallback

  const sameSite = ((import.meta.env.VITE_API_BASE_URLS as string | undefined) ?? '')
    .split(',')
    .map(url => url.trim())
    .find(url => {
      try {
        return parentDomain(new URL(url).hostname) === pageParent
      } catch {
        return false
      }
    })
  return sameSite ?? fallback
}

const ENV = {
  API_BASE_URL: resolveApiBaseUrl(),
  APP_TITLE: import.meta.env.VITE_APP_TITLE as string,
  API_KEY: import.meta.env.VITE_API_KEY as string,
  API_FILE_URL: import.meta.env.VITE_API_FILE_URL as string,
} as const

export default ENV
