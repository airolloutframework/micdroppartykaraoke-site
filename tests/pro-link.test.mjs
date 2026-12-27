// Tests for the MicDrop Party Karaoke purchase lookup. Run: node --test tests/pro-link.test.mjs
import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { handle, keyFor, config, MAX_IDS } from '../netlify/functions/pro-link.mjs'

const URL_ = 'https://micdroppartykaraoke.com/api/pro-link'
const realFetch = globalThis.fetch, realLog = console.log
let data, logs, users
const store = {
  get: async key => (data.has(key) ? JSON.parse(data.get(key)) : null),
  setJSON: async (key, value) => void data.set(key, JSON.stringify(value)),
  delete: async key => void data.delete(key),
}
beforeEach(() => {
  data = new Map(); logs = []
  users = { 'a.b.sam': { email: 'sam@example.com', email_confirmed_at: '2026-12-27' }, 'a.b.new': { email: 'sam@example.com' }, 'a.b.pat': { email: 'pat@example.com', email_confirmed_at: '2026-12-27' } }
  console.log = line => logs.push(line)
  globalThis.fetch = async (url, { headers }) => {
    assert.equal(url, 'https://dnngxvkauxvwuocnlhwz.supabase.co/auth/v1/user')
    const user = users[headers.authorization.slice(7)]
    return user === 'down' ? new Response('', { status: 502 }) : user ? Response.json(user) : new Response('{}', { status: 403 })
  }
})
afterEach(() => { globalThis.fetch = realFetch; console.log = realLog })

const file = (email, id, headers = { origin: 'https://micdroppartykaraoke.com' }) => handle(new Request(URL_, { method: 'POST', headers, body: JSON.stringify({ email, id }) }), store)
const as = (token, method = 'GET') => handle(new Request(URL_, { method, headers: { authorization: `Bearer ${token}`, 'x-app-key': 'public_key_123' } }), store)

test('a purchase filed under an email comes back only to the person who proves that email', async () => {
  const id = randomUUID()
  const filed = await file(' Sam@Example.com ', id)
  assert.equal(filed.status, 200)
  assert.deepEqual(await filed.json(), { ok: true })
  assert.deepEqual((await (await as('a.b.sam')).json()).ids, [id])
  assert.deepEqual((await (await as('a.b.pat')).json()).ids, [])
})

test('no sign-in, a made-up one, or an unconfirmed email gets nothing', async () => {
  await file('sam@example.com', randomUUID())
  assert.equal((await handle(new Request(URL_), store)).status, 401)
  assert.equal((await as('x.y.z')).status, 401)
  assert.equal((await as('a.b.new')).status, 401)
  assert.equal((await as('a.b.new', 'DELETE')).status, 401)
  assert.equal(data.size, 1)
})

test('filing never tells whether an email already has purchases', async () => {
  const first = await (await file('sam@example.com', randomUUID())).json()
  assert.deepEqual(await (await file('sam@example.com', randomUUID())).json(), first)
})

test('never stores or logs the email', async () => {
  await file('sam@example.com', randomUUID())
  assert.deepEqual([...data.keys()], [keyFor('sam@example.com')])
  assert.doesNotMatch(JSON.stringify([...data]) + logs.join(), /sam|example/)
})

test('filing twice keeps one, and a full list refuses new ones without losing old ones', async () => {
  const id = randomUUID()
  await file('sam@example.com', id); await file('sam@example.com', id)
  assert.equal((await (await as('a.b.sam')).json()).ids.length, 1)
  for (let i = 1; i < MAX_IDS; i++) assert.equal((await file('sam@example.com', randomUUID())).status, 200)
  assert.equal((await file('sam@example.com', randomUUID())).status, 409)
  assert.equal((await (await as('a.b.sam')).json()).ids[0], id)
})

test('two devices at the same moment both get filed', async () => {
  const ids = [randomUUID(), randomUUID()]
  await Promise.all(ids.map(id => file('sam@example.com', id)))
  assert.deepEqual((await (await as('a.b.sam')).json()).ids.sort(), [...ids].sort())
})

test('refuses other websites, bad emails and guessable numbers', async () => {
  assert.equal((await file('sam@example.com', randomUUID(), { origin: 'https://evil.example' })).status, 403)
  assert.equal((await file('sam@example.com', randomUUID(), {})).status, 403)
  assert.equal((await file('nope', randomUUID())).status, 400)
  for (const id of ['sam@example.com', '1', '', null, '00000000-0000-0000-0000-000000000000']) assert.equal((await file('sam@example.com', id)).status, 400, String(id))
  assert.equal(data.size, 0)
})

test('Delete Account forgets that person only', async () => {
  await file('sam@example.com', randomUUID()); await file('pat@example.com', randomUUID())
  assert.equal((await as('a.b.sam', 'DELETE')).status, 200)
  assert.deepEqual([...data.keys()], [keyFor('pat@example.com')])
})

test('trouble is reported as trouble, never as "no purchases"', async () => {
  users['a.b.sam'] = 'down'
  assert.equal((await as('a.b.sam')).status, 503)
  const broken = { ...store, get: async () => { throw new Error('x') } }
  assert.equal((await handle(new Request(URL_, { method: 'POST', headers: { origin: 'https://micdroppartykaraoke.com' }, body: JSON.stringify({ email: 'sam@example.com', id: randomUUID() }) }), broken)).status, 503)
})

test('lives at /api/pro-link, with a rate limit', async () => {
  assert.equal(config.path, '/api/pro-link')
  assert.ok(config.rateLimit.windowLimit <= 20)
  assert.equal((await handle(new Request(URL_, { method: 'PUT', body: '' }), store)).status, 405)
})
