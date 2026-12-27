// MicDrop Party Karaoke: GET /api/region tells the marketing pages whether to ask for analytics
// consent first. It reads the country Netlify already knows from the request (no cookies, no
// third-party calls) and returns only coarse answers. Nothing is logged or stored.
//
//   { "region": "eea_uk_ca" }  EU/EEA, UK, Switzerland or Canada: ask first, nothing loads before Accept
//   { "region": "other" }      everywhere else: analytics on by default, with an opt-out
// Unknown country: "eea_uk_ca" (the safe default). The page also treats any failure that way.
//
// It also says whether Pro Host can be bought in the browser version there: "pro_sold_here", true or
// false. US only for now (owner decision, 2026-12-27: other places want tax filings from the first
// sale). Unknown country: false. US territories have their own codes and their own tax rules: not sold.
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

/** Where the browser version sells Pro Host. Add a country here only once its tax is sorted out. */
export const PRO_SOLD_IN = new Set(['US'])

const clean = code => (typeof code === 'string' ? code.trim().toUpperCase() : '')

export const proSoldIn = code => PRO_SOLD_IN.has(clean(code))

export function regionFor(code) {
  const c = clean(code)
  if (!/^[A-Z]{2}$/.test(c)) return 'eea_uk_ca'
  return ASK_FIRST.has(c) ? 'eea_uk_ca' : 'other'
}

export default async function handler(req, context = {}) {
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } })
  const country = context.geo?.country?.code
  let region = regionFor(country)
  const sim = new URL(req.url).searchParams.get('simulate')
  const where = context.deploy?.context
  if ((sim === 'eea_uk_ca' || sim === 'other') && where && where !== 'production') region = sim
  return new Response(JSON.stringify({ region, pro_sold_here: proSoldIn(country) }), { status: 200, headers })
}

export const config = { path: '/api/region' }
