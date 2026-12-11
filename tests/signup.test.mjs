// Tests for the MicDrop Party Karaoke signup function, with MailerLite stubbed. Run: node --test
import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import handler, { MESSAGES, validEmail, config } from '../netlify/functions/signup.mjs'

const ORIGIN = 'https://micdroppartykaraoke.com'
const EMAIL = 'singer.test+launch@example.com'
const KEY = 'test-key-not-real-123'
let calls, logs, realFetch, realLog, realErr, realWarn, mlResponse

beforeEach(() => {
  calls = []; logs = []
  realFetch = globalThis.fetch; realLog = console.log; realErr = console.error; realWarn = console.warn
  console.log = console.error = console.warn = (...a) => logs.push(a.join(' '))
  globalThis.Netlify = { env: { get: k => ({ MAILERLITE_API_KEY: KEY, MAILERLITE_GROUP_ID: '206582979674244851' })[k] } }
  mlResponse = () => new Response(JSON.stringify({ data: { id: '1' } }), { status: 201 })
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return typeof mlResponse === 'function' ? mlResponse() : mlResponse }
})
afterEach(() => {
  globalThis.fetch = realFetch; console.log = realLog; console.error = realErr; console.warn = realWarn
  delete globalThis.Netlify
  const all = logs.join('\n')
  assert.ok(!all.includes('@'), 'no email address in logs: ' + all)
  assert.ok(!all.includes(KEY), 'no API key in logs')
})

const post = (body, { origin = ORIGIN, type = 'application/json', method = 'POST', accept = 'application/json', headers = {} } = {}) =>
  new Request('https://micdroppartykaraoke.com/api/signup', {
    method, headers: { origin, 'content-type': type, accept, ...headers },
    body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
const json = async r => ({ status: r.status, ...(await r.json()) })

test('valid email: creates the subscriber in the group with no status (account double opt-in applies)', async () => {
  const r = await json(await handler(post({ email: EMAIL, consent: true, website: '' })))
  assert.deepEqual([r.status, r.ok, r.message], [200, true, MESSAGES.ok])
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://connect.mailerlite.com/api/subscribers')
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${KEY}`)
  const sent = JSON.parse(calls[0].init.body)
  assert.deepEqual(sent, { email: EMAIL, groups: ['206582979674244851'] })
  assert.ok(!('status' in sent) && !('ip_address' in sent))
})

test('form-encoded post (no JavaScript) works and returns a small page', async () => {
  const r = await handler(post(`email=${encodeURIComponent(EMAIL)}&consent=on&website=`, { type: 'application/x-www-form-urlencoded', accept: 'text/html', headers: { referer: 'https://micdroppartykaraoke.com/karaoke-party' } }))
  assert.equal(r.status, 200)
  const html = await r.text()
  assert.match(html, /Check your inbox to confirm your email\./)
  assert.match(html, /href="\/karaoke-party#signup"/)
  assert.equal(calls.length, 1)
})

test('existing subscriber (200) gets the same message: never reveals membership', async () => {
  mlResponse = () => new Response('{}', { status: 200 })
  const r = await json(await handler(post({ email: EMAIL, consent: true })))
  assert.deepEqual([r.status, r.message], [200, MESSAGES.ok])
})

test('previously unsubscribed (422 without an email error) gets the same message and nothing else is sent', async () => {
  mlResponse = () => new Response(JSON.stringify({ message: 'The given data was invalid.', errors: { status: ['x'] } }), { status: 422 })
  const r = await json(await handler(post({ email: EMAIL, consent: true })))
  assert.deepEqual([r.status, r.message], [200, MESSAGES.ok])
  assert.equal(calls.length, 1)
})

test('invalid email is rejected before MailerLite', async () => {
  for (const email of ['', 'nope', 'a@b', 'a b@example.com', 'x@example..com', '.x@example.com', 'x@-example.com', 'a'.repeat(250) + '@example.com', 42]) {
    const r = await json(await handler(post({ email, consent: true })))
    assert.deepEqual([r.status, r.message], [400, MESSAGES.invalid], String(email))
  }
  assert.equal(calls.length, 0)
})

test('MailerLite saying the email is invalid maps to the invalid message', async () => {
  mlResponse = () => new Response(JSON.stringify({ errors: { email: ['The email must be a valid email address.'] } }), { status: 422 })
  const r = await json(await handler(post({ email: EMAIL, consent: true })))
  assert.deepEqual([r.status, r.message], [400, MESSAGES.invalid])
})

test('missing consent is rejected', async () => {
  for (const consent of [undefined, false, 'false', '', 'off']) {
    const r = await json(await handler(post({ email: EMAIL, consent })))
    assert.deepEqual([r.status, r.message], [400, MESSAGES.consent])
  }
  assert.equal(calls.length, 0)
})

test('honeypot filled: pretends success, calls nothing', async () => {
  const r = await json(await handler(post({ email: EMAIL, consent: true, website: 'http://spam.example' })))
  assert.deepEqual([r.status, r.message], [200, MESSAGES.ok])
  assert.equal(calls.length, 0)
})

test('wrong origin is refused; allowed origins include www and deploy previews', async () => {
  for (const origin of ['https://evil.example', '', 'http://micdroppartykaraoke.com', 'https://micdroppartykaraoke.com.evil.example', 'https://deploy-preview-3--someoneelse.netlify.app']) {
    assert.equal((await handler(post({ email: EMAIL, consent: true }, { origin }))).status, 403, origin)
  }
  for (const origin of ['https://www.micdroppartykaraoke.com', 'https://deploy-preview-2--micdroppartykaraoke.netlify.app']) {
    assert.equal((await handler(post({ email: EMAIL, consent: true }, { origin }))).status, 200, origin)
  }
})

test('wrong method gets 405 with Allow: POST', async () => {
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const r = await handler(post({}, { method }))
    assert.equal(r.status, 405); assert.equal(r.headers.get('allow'), 'POST')
  }
  assert.equal(calls.length, 0)
})

test('body over 2 KB is refused', async () => {
  const r = await handler(post({ email: EMAIL, consent: true, pad: 'x'.repeat(3000) }))
  assert.equal(r.status, 413); assert.equal(calls.length, 0)
})

test('unsupported content type or broken JSON is refused', async () => {
  assert.equal((await handler(post('{not json', {}))).status, 400)
  assert.equal((await handler(post('email=x', { type: 'text/plain' }))).status, 400)
  assert.equal(calls.length, 0)
})

test('missing environment variables: friendly 503, nothing sensitive logged', async () => {
  for (const missing of ['MAILERLITE_API_KEY', 'MAILERLITE_GROUP_ID']) {
    globalThis.Netlify = { env: { get: k => (k === missing ? undefined : { MAILERLITE_API_KEY: KEY, MAILERLITE_GROUP_ID: '1' }[k]) } }
    const r = await json(await handler(post({ email: EMAIL, consent: true })))
    assert.deepEqual([r.status, r.message], [503, MESSAGES.unavailable])
  }
  assert.equal(calls.length, 0)
  assert.ok(logs.every(l => l === 'signup: config-missing'))
})

test('MailerLite errors and timeouts: generic try-again message', async () => {
  for (const make of [() => new Response('{}', { status: 500 }), () => new Response('{}', { status: 429 }), () => new Response('{}', { status: 401 }), () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }) }, () => { throw new TypeError('fetch failed') }]) {
    mlResponse = make
    const r = await json(await handler(post({ email: EMAIL, consent: true })))
    assert.deepEqual([r.status, r.message], [502, MESSAGES.later])
  }
})

test('logs carry only short labels', async () => {
  await handler(post({ email: EMAIL, consent: true }))
  await handler(post({ email: 'bad', consent: true }))
  assert.deepEqual(logs, ['signup: ok-201', 'signup: invalid'])
})

test('config: custom path and a Netlify rate limit', () => {
  assert.equal(config.path, '/api/signup')
  assert.equal(config.rateLimit.windowLimit, 5)
  assert.ok(validEmail('Pat.O-Neil+tag@sub.example.co.uk'))
})
