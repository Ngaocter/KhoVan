import app from '../backend/src/server.js'

export default function handler(
  req: Parameters<typeof app>[0],
  res: Parameters<typeof app>[1],
) {
  const [pathname, query = ''] = (req.url ?? '/').split('?', 2)
  const params = new URLSearchParams(query)
  const originalPath = params.get('__vercel_path')

  if (originalPath?.startsWith('/api/')) {
    params.delete('__vercel_path')
    req.url = `${originalPath}${params.size > 0 ? `?${params.toString()}` : ''}`
  } else {
    req.url = `${pathname}${query ? `?${query}` : ''}`
  }

  app(req, res)
}
