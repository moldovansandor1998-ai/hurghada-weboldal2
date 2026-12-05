import { next, waitUntil } from '@vercel/functions'
import { publicTrafficRequest } from './server/site-traffic.js'

export default function trafficProxy(request: Request) {
  try {
    if (process.env.VERCEL_ENV !== 'production') return next()
    const input = publicTrafficRequest(request)
    const database = process.env.SUPABASE_URL
    const service = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (input && database && service) {
      // No headers, full URL, IP or visitor identifier cross this boundary.
      waitUntil(fetch(`${database}/rest/v1/rpc/site_traffic_count`, {
        method: 'POST',
        headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(4500),
      }).then(response => {
        if (!response.ok) console.warn('Public traffic count unavailable', response.status)
      }).catch(() => { console.warn('Public traffic count unavailable') }))
    }
  } catch {
    // Metrics cannot block the page, even if the provider is unavailable.
  }
  return next()
}
