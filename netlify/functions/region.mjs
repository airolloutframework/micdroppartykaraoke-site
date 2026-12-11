// MicDrop Party Karaoke: GET /api/region tells the marketing pages whether to ask for analytics
// consent first. It reads the country Netlify already knows from the request (no cookies, no
// third-party calls) and returns only a coarse region. Nothing is logged or stored.
//
//   { "region": "eea_uk_ca" }  EU/EEA, UK, Switzerland or Canada: ask first, nothing loads before Accept
//   { "region": "other" }      everywhere else: analytics on by default, with an opt-out
// Unknown country: "eea_uk_ca" (the safe default). The page also treats any failure that way.
//
// Testing: on deploy previews and local dev only, ?simulate=eea_uk_ca or ?simulate=other overrides
// the answer. Production ignores it.

export const ASK_FIRST = new Set([
  // EU
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT',
  'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  // rest of the EEA, Switzerland, UK (and its Crown Dependencies and Gibraltar), Canada
  'IS', 'LI', 'NO', 'CH', 'GB', 'GG', 'JE', 'IM', 'GI', 'CA',
])

export function regionFor(code) {
  const c = typeof code === 'string' ? code.trim().toUpperCase() : ''
  if (!/^[A-Z]{2}$/.test(c)) return 'eea_uk_ca'
  return ASK_FIRST.has(c) ? 'eea_uk_ca' : 'other'
}

export default async function handler(req, context = {}) {
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } })
  let region = regionFor(context.geo?.country?.code)
  const sim = new URL(req.url).searchParams.get('simulate')
  const where = context.deploy?.context
  if ((sim === 'eea_uk_ca' || sim === 'other') && where && where !== 'production') region = sim
  return new Response(JSON.stringify({ region }), { status: 200, headers })
}

export const config = { path: '/api/region' }
