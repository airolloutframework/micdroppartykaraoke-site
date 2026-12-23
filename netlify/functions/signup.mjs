// MicDrop Party Karaoke launch list signup: POST /api/signup -> MailerLite.
// The MailerLite key lives only in Netlify environment variables (scope: Functions).
// Never log an email address, an IP address or the key: logs carry a short result label only.
//
// Double opt-in: the subscriber is created WITHOUT a status, so MailerLite applies the account's
// "Double opt-in for API and integrations" setting: a new subscriber starts as `unconfirmed` and gets
// the confirmation email. Existing active subscribers are only added to the group; previously
// unsubscribed people are left as they are (MailerLite answers 422 and we show the normal success).

const ML_URL = 'https://connect.mailerlite.com/api/subscribers'
const MAX_BODY = 2048
const TIMEOUT_MS = 8000
const ALLOWED = [/^https:\/\/(www\.)?micdroppartykaraoke\.com$/, /^https:\/\/deploy-preview-\d+--micdroppartykaraoke\.netlify\.app$/]

export const MESSAGES = {
  ok: 'Check your inbox to confirm your email.',
  invalid: 'Please enter a valid email address.',
  consent: 'Please tick the box so we can email you.',
  later: 'Something went wrong. Please try again later.',
  unavailable: 'Signup isn’t available right now. Please try again later.',
}

const env = k => globalThis.Netlify?.env?.get(k) ?? process.env[k]
const log = label => console.log(`signup: ${label}`)

export function validEmail(s) {
  if (typeof s !== 'string') return false
  s = s.trim()
  if (s.length < 6 || s.length > 254 || /\s/.test(s)) return false
  const m = s.match(/^([^@]{1,64})@([^@]+)$/)
  if (!m) return false
  const [, local, domain] = m
  if (/^\.|\.$|\.\./.test(local) || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false
  return /^(?=.{4,253}$)([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(domain)
}

const truthy = v => v === true || v === 'true' || v === 'on' || v === '1' || v === 'yes'

async function readBody(req) {
  const len = Number(req.headers.get('content-length') || 0)
  if (len > MAX_BODY) return { tooBig: true }
  const text = await req.text()
  if (text.length > MAX_BODY) return { tooBig: true }
  const type = (req.headers.get('content-type') || '').toLowerCase()
  try {
    if (type.includes('application/json')) return { data: JSON.parse(text || '{}') }
    if (type.includes('application/x-www-form-urlencoded')) return { data: Object.fromEntries(new URLSearchParams(text)) }
  } catch { return { data: null } }
  return { data: null }
}

// A visitor without JavaScript posts the form normally: answer with a small page instead of JSON.
function respond(req, status, key) {
  const wantsHtml = (req.headers.get('accept') || '').includes('text/html') && !(req.headers.get('content-type') || '').includes('json')
  const ok = key === 'ok'
  const headers = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }
  if (!wantsHtml) return Response.json({ ok, message: MESSAGES[key] }, { status, headers })
  const back = (() => { try { const r = new URL(req.headers.get('referer') || ''); return ALLOWED.some(a => a.test(r.origin)) ? r.pathname : '/' } catch { return '/' } })()
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${ok ? 'Almost there' : 'Launch list'} | MicDrop Party Karaoke</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1026;color:#f6f1e7;font:18px/1.5 system-ui,sans-serif;text-align:center;padding:24px}h1{color:#f5c04a;font-size:28px}a{display:inline-block;margin-top:16px;padding:12px 22px;border-radius:999px;background:#f5c04a;color:#0b1026;font-weight:700;text-decoration:none}</style></head><body><main><h1>${ok ? 'Almost there!' : 'MicDrop Party Karaoke'}</h1><p>${MESSAGES[key]}</p><a href="${back}#signup">Back to MicDrop Party Karaoke</a></main></body></html>`
  return new Response(html, { status, headers: { ...headers, 'content-type': 'text/html; charset=utf-8' } })
}

export default async function handler(req) {
  if (req.method !== 'POST') { log('method'); return new Response('Method Not Allowed', { status: 405, headers: { allow: 'POST' } }) }
  const origin = req.headers.get('origin') || ''
  if (!ALLOWED.some(a => a.test(origin))) { log('origin'); return Response.json({ ok: false, message: MESSAGES.later }, { status: 403 }) }

  const { data, tooBig } = await readBody(req)
  if (tooBig) { log('too-big'); return respond(req, 413, 'later') }
  if (!data || typeof data !== 'object') { log('bad-body'); return respond(req, 400, 'later') }

  // Honeypot: a bot filled the hidden field. Pretend it worked and do nothing.
  if (typeof data.trap === 'string' && data.trap.trim() !== '') { log('honeypot'); return respond(req, 200, 'ok') }

  const email = typeof data.email === 'string' ? data.email.trim() : ''
  if (!validEmail(email)) { log('invalid'); return respond(req, 400, 'invalid') }
  if (!truthy(data.consent)) { log('consent'); return respond(req, 400, 'consent') }

  const r = await subscribe(email)
  return respond(req, r.status, r.key)
}

// Adds one address to the launch group. Also used by the MCP server's notify_me_at_launch tool.
// Returns { status, key } where key is a MESSAGES key. The caller has already checked validity and consent.
export async function subscribe(email) {
  const key = env('MAILERLITE_API_KEY'), group = env('MAILERLITE_GROUP_ID')
  if (!key || !group) { log('config-missing'); return { status: 503, key: 'unavailable' } }

  let res
  try {
    res = await fetch(ML_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email, groups: [String(group)] }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (e) {
    log(e?.name === 'TimeoutError' ? 'mailerlite-timeout' : 'mailerlite-network')
    return { status: 502, key: 'later' }
  }

  if (res.status === 200 || res.status === 201) { log(`ok-${res.status}`); return { status: 200, key: 'ok' } }
  if (res.status === 422) {
    let errors = {}
    try { errors = (await res.json())?.errors || {} } catch {}
    if (errors.email) { log('mailerlite-422-email'); return { status: 400, key: 'invalid' } }
    // e.g. a previously unsubscribed address: change nothing, never reveal it.
    log('mailerlite-422'); return { status: 200, key: 'ok' }
  }
  log(`mailerlite-${res.status}`)
  return { status: 502, key: 'later' }
}

// Netlify-managed rate limit (per IP and domain), plus the custom path. No database needed.
export const config = {
  path: '/api/signup',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 5 },
}
