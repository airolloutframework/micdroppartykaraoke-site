// Tests for the MicDrop Party Karaoke MCP server, with MailerLite and the daily counter stubbed. Run: node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeHandler, TOOLS } from '../netlify/functions/mcp.mjs'
import { SONGS } from '../netlify/lib/site-data.mjs'

const V = '2026-07-28', META = { 'io.modelcontextprotocol/protocolVersion': V, 'io.modelcontextprotocol/clientCapabilities': {} }
const ids = new Set(SONGS.map(s => s[0]))
const h = makeHandler({ takeNotifySlot: async () => true })
const post = (body, headers = {}, handler = h) => handler(new Request('https://micdroppartykaraoke.com/mcp', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }))
const modern = (method, params = {}, headers = {}, handler) => post({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: META } }, { 'mcp-protocol-version': V, 'mcp-method': method, ...(params.name ? { 'mcp-name': params.name } : {}), ...headers }, handler)
const call = async (name, args, handler) => (await (await modern('tools/call', { name, arguments: args }, {}, handler)).json()).result
const legacy = (method, params, headers) => post({ jsonrpc: '2.0', id: 7, method, params }, headers)

test('discover: versions, identity and cache hints', async () => {
  const { result } = await (await modern('server/discover')).json()
  assert.equal(result.resultType, 'complete'); assert.equal(result.supportedVersions[0], V)
  assert.ok(result.ttlMs > 0); assert.equal(result.cacheScope, 'public')
  assert.equal(result._meta['io.modelcontextprotocol/serverInfo'].title, 'MicDrop Party Karaoke')
})
test('legacy handshake still works, with no session', async () => {
  const r = await legacy('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } })
  assert.equal(r.headers.get('mcp-session-id'), null)
  const j = await r.json(); assert.equal(j.result.protocolVersion, '2025-06-18'); assert.equal(j.result.resultType, undefined)
  assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202)
  assert.equal((await (await legacy('tools/list', {}, { 'mcp-protocol-version': '2025-06-18' })).json()).result.tools.length, TOOLS.length)
  assert.deepEqual((await (await legacy('ping')).json()).result, {})
  assert.equal((await (await legacy('initialize', { protocolVersion: '1999-01-01' })).json()).result.protocolVersion, '2025-11-25')
})
test('header rules: mismatch, missing and unsupported versions', async () => {
  const bad = async (r, code) => { assert.equal(r.status, 400); assert.equal((await r.json()).error.code, code) }
  await bad(await modern('tools/list', {}, { 'mcp-method': 'tools/call' }), -32020)
  await bad(await modern('tools/call', { name: 'get_app_facts' }, { 'mcp-name': 'other' }), -32020)
  await bad(await post({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: META } }), -32020)
  const r = await post({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '1900-01-01' } } }, { 'mcp-protocol-version': '1900-01-01', 'mcp-method': 'tools/list' })
  const j = await r.json(); assert.equal(r.status, 400); assert.equal(j.error.code, -32022); assert.ok(j.error.data.supported.includes(V))
  assert.equal((await modern('nope')).status, 404)
  assert.equal((await modern('tools/call', { name: 'get_app_facts' }, { 'mcp-name': `=?base64?${btoa('get_app_facts')}?=` })).status, 200)
})
test('transport: origins, methods, size and junk', async () => {
  assert.equal((await modern('tools/list', {}, { origin: 'https://evil.example' })).status, 403)
  assert.equal((await modern('tools/list', {}, { origin: 'https://claude.ai' })).headers.get('access-control-allow-origin'), 'https://claude.ai')
  assert.equal((await modern('tools/list', {}, { origin: 'https://claude.ai.evil.example' })).status, 403)
  assert.equal((await h(new Request('https://micdroppartykaraoke.com/mcp'))).status, 405)
  assert.equal((await post('{nope')).status, 400); assert.equal((await post('[]')).status, 400); assert.equal((await post('x'.repeat(20000))).status, 413)
})
test('server card matches the live server', async () => {
  const r = await h(new Request('https://micdroppartykaraoke.com/mcp/server-card'))
  assert.equal(r.headers.get('content-type'), 'application/mcp-server-card+json')
  const c = await r.json(); assert.match(c.name, /^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/); assert.ok(c.description.length <= 100); assert.equal(c.remotes[0].url, 'https://micdroppartykaraoke.com/mcp')
})
test('search: accents and apostrophes do not matter, limits hold', async () => {
  assert.equal((await call('search_karaoke_songs', { query: 'dont stop believin' })).structuredContent.songs[0].artist, 'Journey')
  assert.ok((await call('search_karaoke_songs', { query: 'beyonce' })).structuredContent.total >= 3)
  const r = (await call('search_karaoke_songs', { genre: '80s', limit: 5 })).structuredContent; assert.equal(r.songs.length, 5); assert.ok(r.songs.every(s => s.genre === '80s' && ids.has(s.id)))
  assert.equal((await call('search_karaoke_songs', { query: 'zzzz' })).structuredContent.total, 0)
})
test('plan: right size, no repeats, real songs, no surprise Christmas', async () => {
  for (let i = 0; i < 30; i++) {
    const { songs, queue_url } = (await call('plan_karaoke_night', { song_count: 12 })).structuredContent
    assert.equal(songs.length, 12); assert.equal(new Set(songs.map(s => s.id)).size, 12); assert.ok(songs.every(s => s.genre !== 'Christmas' && s.party_starter))
    assert.deepEqual(new URL(queue_url).searchParams.get('queue').split(','), songs.map(s => s.id))
  }
  const p = (await call('plan_karaoke_night', { genres: ['Rock'], song_ids: ['sweet-caroline-neil-diamond'], song_count: 4 })).structuredContent.songs
  assert.equal(p[0].id, 'sweet-caroline-neil-diamond'); assert.equal(p.length, 4); assert.ok(p.slice(1).every(s => s.genre === 'Rock'))
  assert.equal((await call('plan_karaoke_night', { song_ids: ['nope'] })).isError, true)
})
test('bad arguments are refused', async () => {
  for (const [n, a] of [['search_karaoke_songs', { limit: 999 }], ['search_karaoke_songs', { genre: 'Polka' }], ['search_karaoke_songs', { x: 1 }], ['get_party_guide', {}], ['get_party_guide', { topic: '__proto__' }], ['plan_karaoke_night', { genres: 'Rock' }]]) assert.equal((await call(n, a)).isError, true, n + JSON.stringify(a))
})
test('every guide opens, and nothing breaks the naming rule', async () => {
  for (const topic of TOOLS.find(t => t.name === 'get_party_guide').inputSchema.properties.topic.enum) {
    const r = await call('get_party_guide', { topic }); assert.ok(r.structuredContent.answer.length > 80, topic); assert.doesNotMatch(r.content[0].text, /mic ?drop karaoke/i)
  }
})
test('launch list: needs consent, a valid address and a free slot; never echoes or logs the address', async () => {
  const real = globalThis.fetch, log = console.log, logs = []; let sent = 0
  globalThis.Netlify = { env: { get: () => 'x' } }; globalThis.fetch = async () => { sent++; return new Response('{}', { status: 201 }) }; console.log = (...a) => logs.push(a.join(' '))
  try {
    assert.equal((await call('notify_me_at_launch', { email: 'a.singer@example.com' })).isError, true)
    assert.equal((await call('notify_me_at_launch', { email: 'a.singer@example.com', person_agreed: false })).isError, true)
    assert.equal((await call('notify_me_at_launch', { email: 'nope', person_agreed: true })).isError, true)
    assert.equal((await call('notify_me_at_launch', { email: 'a.singer@example.com', person_agreed: true }, makeHandler({ takeNotifySlot: async () => false }))).isError, true)
    assert.equal(sent, 0)
    const r = await call('notify_me_at_launch', { email: 'a.singer@example.com', person_agreed: true })
    assert.equal(sent, 1); assert.ok(!r.isError); assert.ok(!JSON.stringify(r).includes('a.singer')); assert.ok(!logs.join().includes('@'))
  } finally { globalThis.fetch = real; console.log = log; delete globalThis.Netlify }
})
test('facts and card carry the official links and the not-a-venue line', async () => {
  const f = (await call('get_app_facts', {})).structuredContent
  assert.equal(f.official_links.youtube, 'https://www.youtube.com/@MicDropPartyKaraoke'); assert.equal(f.official_links.app_store, 'https://apps.apple.com/app/id6843828438')
  assert.match(f.not_a_venue, /not a karaoke venue and is not affiliated/)
  const c = await (await h(new Request('https://micdroppartykaraoke.com/mcp/server-card'))).json()
  assert.deepEqual(c._meta['com.micdroppartykaraoke/official-links'], f.official_links)
})
