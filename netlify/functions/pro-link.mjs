// MicDrop Party Karaoke: /api/pro-link lets people buy Pro Host in the browser without a code first.
//
// A buyer who isn't signed in gets a random purchase number (a UUID, their RevenueCat ID). Before the card
// form opens, the page files that number here under the email they typed. On another device they prove the
// email is theirs with a 6-digit code (Supabase Auth), and only then does this hand the number back.
//
//   POST   { email, id }       files a purchase number. Anyone may; it says nothing about the email.
//   GET    + the sign-in       the numbers filed under the signed-in person's own, confirmed email
//   DELETE + the sign-in       forgets them (part of Delete Account)
//
// Stored: SHA-256 of the email, the numbers and the day. Never the email itself, never a card, never a name.
// The sign-in is checked with Supabase on every request; the page sends the app's public key along with it,
// so no key lives in this repo. Logs carry a short label only.
import { createHash } from 'node:crypto'
import { validEmail } from './signup.mjs'

const SUPABASE_USER = 'https://dnngxvkauxvwuocnlhwz.supabase.co/auth/v1/user'
const ALLOWED = [/^https:\/\/(www\.)?micdroppartykaraoke\.com$/, /^https:\/\/deploy-preview-\d+--micdroppartykaraoke\.netlify\.app$/]
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const MAX_BODY = 1024
const TIMEOUT_MS = 8000
/** Nobody needs more. Old numbers are never pushed out by new ones, so junk can't bury a real purchase. */
export const MAX_IDS = 20

const log = label => console.log(`pro-link: ${label}`)
const answer = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } })
export const keyFor = email => createHash('sha256').update(email.trim().toLowerCase()).digest('hex')

/** The signed-in person's confirmed email, null if the sign-in is no good. Throws when Supabase can't be reached. */
async function emailOf(req) {
  const auth = req.headers.get('authorization') || '', apikey = req.headers.get('x-app-key') || ''
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth) || !/^[\w.-]{10,400}$/.test(apikey)) return null
  const res = await fetch(SUPABASE_USER, { headers: { authorization: auth, apikey }, signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (res.status >= 500 || res.status === 429) throw new Error('supabase')
  if (!res.ok) return null
  const user = await res.json()
  return typeof user?.email === 'string' && user.email && user.email_confirmed_at ? user.email : null
}

const idsIn = record => (Array.isArray(record?.ids) ? record.ids : [])

async function file(req, store) {
  if (!ALLOWED.some(a => a.test(req.headers.get('origin') || ''))) { log('origin'); return answer(403, { ok: false }) }
  const text = await req.text()
  let data = null
  try { data = text.length <= MAX_BODY ? JSON.parse(text) : null } catch {}
  if (!validEmail(data?.email)) { log('bad-email'); return answer(400, { ok: false, why: 'email' }) }
  if (typeof data.id !== 'string' || !UUID.test(data.id)) { log('bad-id'); return answer(400, { ok: false }) }
  const key = keyFor(data.email)
  // Two devices filing at the same moment could overwrite each other: read back, and try again if ours is missing.
  for (let attempt = 0; attempt < 3; attempt++) {
    const ids = idsIn(await store.get(key, { type: 'json' }))
    if (ids.some(entry => entry.id === data.id)) { log('filed'); return answer(200, { ok: true }) }
    if (ids.length >= MAX_IDS) { log('full'); return answer(409, { ok: false, why: 'full' }) }
    await store.setJSON(key, { ids: [...ids, { id: data.id, at: new Date().toISOString().slice(0, 10) }] })
  }
  const kept = idsIn(await store.get(key, { type: 'json' })).some(entry => entry.id === data.id)
  log(kept ? 'filed' : 'not-kept')
  return kept ? answer(200, { ok: true }) : answer(503, { ok: false })
}

export async function handle(req, store) {
  try {
    if (req.method === 'POST') return await file(req, store)
    if (req.method !== 'GET' && req.method !== 'DELETE') return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, POST, DELETE' } })
    const email = await emailOf(req)
    if (!email) { log('signed-out'); return answer(401, { ok: false }) }
    if (req.method === 'DELETE') {
      await store.delete(keyFor(email))
      log('forgotten')
      return answer(200, { ok: true })
    }
    return answer(200, { ok: true, ids: idsIn(await store.get(keyFor(email), { type: 'json' })).map(entry => entry.id) })
  } catch {
    log('unavailable')
    return answer(503, { ok: false })
  }
}

export default async function handler(req) {
  const { getStore } = await import('@netlify/blobs')
  return handle(req, getStore({ name: 'web-pro', consistency: 'strong' }))
}

export const config = {
  path: '/api/pro-link',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 20 },
}
