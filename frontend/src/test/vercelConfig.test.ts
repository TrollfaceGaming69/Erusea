import rawConfig from '../../vercel.json?raw'

/**
 * frontend/vercel.json sends /api and /sanctum requests to the Laravel API on
 * Railway, so the browser only ever talks to the Vercel site and the login
 * cookies work as they do with the Vite dev proxy. Every other path serves
 * the React app, so refreshing a page like /inventory doesn't 404.
 */

type Transform = {
  type: string
  op: string
  target: { key: string }
  args: string
  env: string[]
}

type VercelConfig = {
  routes: { src: string; dest: string; transforms: Transform[] }[]
  rewrites: { source: string; destination: string }[]
}

const API_ORIGIN = 'https://erusea-production.up.railway.app'

const config = JSON.parse(rawConfig) as VercelConfig

/** Vercel matches `src` against the whole path. */
const matches = (src: string, path: string) => new RegExp(`^${src}$`).test(path)

/** The URL Vercel forwards a request for `path` to. */
const forwardedUrl = (path: string) => {
  const route = config.routes.find(({ src }) => matches(src, path))
  return route ? path.replace(new RegExp(`^${route.src}$`), route.dest) : null
}

describe('vercel.json', () => {
  it('forwards API and CSRF cookie requests to the same path on Railway', () => {
    expect(forwardedUrl('/api/admin/me')).toBe(`${API_ORIGIN}/api/admin/me`)
    expect(forwardedUrl('/api/user/transactions/ABC123')).toBe(`${API_ORIGIN}/api/user/transactions/ABC123`)
    expect(forwardedUrl('/sanctum/csrf-cookie')).toBe(`${API_ORIGIN}/sanctum/csrf-cookie`)
  })

  it('does not forward the React pages', () => {
    for (const path of ['/', '/login', '/inventory', '/transactions/ABC123', '/apiary']) {
      expect(forwardedUrl(path)).toBeNull()
    }
  })

  it('has a single API route that uses HTTPS', () => {
    expect(config.routes).toHaveLength(1)
    expect(new URL(config.routes[0].dest.replace(/\$\d/g, 'x')).protocol).toBe('https:')
  })

  it('sends the origin secret from the environment, never a value in the file', () => {
    expect(config.routes[0].transforms).toEqual([
      {
        type: 'request.headers',
        op: 'set',
        target: { key: 'x-origin-secret' },
        args: '$ORIGIN_SECRET',
        env: ['ORIGIN_SECRET'],
      },
    ])
  })

  it('serves the React app for every other path', () => {
    expect(config.rewrites).toEqual([{ source: '/(.*)', destination: '/index.html' }])
  })
})
