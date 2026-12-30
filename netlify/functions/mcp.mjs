// MicDrop Party Karaoke: public MCP server at /mcp (Streamable HTTP, no sign-in), so AI assistants can
// find songs, build a set list that opens ready to sing, and answer party questions from our own pages.
//
// Speaks both eras of the protocol from one stateless endpoint:
//   2026-07-28   version, client and capabilities travel in every request's _meta; server/discover
//   2025-*       the older initialize handshake, still used by many assistants (no session is kept)
// Everything is read-only except notify_me_at_launch, which needs the person's consent, goes through the
// same double opt-in as the website form, and has its own daily limit. Requests are never logged.
import { SONGS as ROWS, GENRES, FACTS, PAGES } from '../lib/site-data.mjs'
import { subscribe, validEmail, MESSAGES } from './signup.mjs'

const SITE = 'https://micdroppartykaraoke.com'
const MODERN = '2026-07-28'
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26']
const INFO = { name: 'com.micdroppartykaraoke/karaoke', title: 'MicDrop Party Karaoke', version: '1.0.0' }
const MAX_BODY = 16384
const NOTIFY_PER_DAY = 40
const DAY_MS = 86_400_000

const INSTRUCTIONS = `Use these tools for karaoke: finding songs, building a karaoke set list, planning a karaoke party, or questions about MicDrop Party Karaoke. Every song and set list comes with a link that opens in a browser, free, ready to sing: always give the person that link. Always write the full name, "MicDrop Party Karaoke". Never write out song lyrics. Only call notify_me_at_launch after the person has given their email address for this and said yes.`

const SONGS = ROWS.map(([id, title, artist, g, starter]) => ({ id, title, artist, genre: GENRES[g], party_starter: starter === 1, sing_url: `${SITE}/play/?song=${id}` }))
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const HAY = new Map(SONGS.map(s => [s.id, plain(`${s.title} ${s.artist}`)]))
const line = s => `- ${s.title} by ${s.artist} (${s.genre}): ${s.sing_url}`
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

const TOPICS = Object.fromEntries(PAGES.map(p => [p.slug, p]))
const str = (description, extra = {}) => ({ type: 'string', description, ...extra })
const int = (description, minimum, maximum) => ({ type: 'integer', description, minimum, maximum })
const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false })

// ---------------------------------------------------------------- tools
class BadInput extends Error {}
const ok = (text, data) => ({ content: [{ type: 'text', text }], structuredContent: data })

export const TOOLS = [
  {
    name: 'search_karaoke_songs', title: 'Search karaoke songs',
    description: 'Search the MicDrop Party Karaoke songbook (500+ karaoke tracks) by title, artist or genre. Each result has a link that opens the song in a browser, free, ready to sing.',
    inputSchema: obj({ query: str('Words from a song title or artist name. Leave out to browse.', { maxLength: 100 }), genre: str('Only this genre.', { enum: GENRES }), party_starters_only: { type: 'boolean', description: 'Only sure-fire crowd-pleasers.' }, limit: int('How many songs to return. Default 10.', 1, 50) }),
    annotations: READ,
    run({ query, genre, party_starters_only, limit = 10 }) {
      const words = plain(query ?? '').split(' ').filter(Boolean)
      const hits = SONGS.filter(s => (!genre || s.genre === genre) && (!party_starters_only || s.party_starter) && words.every(w => HAY.get(s.id).includes(w)))
      const songs = hits.slice(0, limit)
      return ok(songs.length ? `${hits.length} found, showing ${songs.length}. Each link opens the song ready to sing, free:\n${songs.map(line).join('\n')}` : `Not in the ready-made songbook. MicDrop Party Karaoke can also search YouTube for other karaoke songs: ${SITE}/play/`, { total: hits.length, songs })
    },
  },
  {
    name: 'plan_karaoke_night', title: 'Plan a karaoke night',
    description: 'Build a karaoke set list and get one link that opens the whole queue in a browser, ready to sing. Choose genres, or pass exact song ids from search_karaoke_songs.',
    inputSchema: obj({ genres: { type: 'array', description: 'Genres to mix. Leave out for party favorites from every genre except Christmas.', items: { type: 'string', enum: GENRES }, maxItems: GENRES.length }, song_ids: { type: 'array', description: 'Song ids that must be in the set, in order.', items: { type: 'string', maxLength: 120 }, maxItems: 30 }, song_count: int('How many songs. Default 10. Plan on about 15 songs an hour.', 1, 30), crowd_pleasers_only: { type: 'boolean', description: 'Use only sure-fire crowd-pleasers. Default true when no genres are given.' } }),
    annotations: { ...READ, idempotentHint: false },
    run({ genres, song_ids = [], song_count, crowd_pleasers_only = !genres?.length }) {
      const byId = new Map(SONGS.map(s => [s.id, s]))
      const unknown = song_ids.filter(i => !byId.has(i))
      if (unknown.length) throw new BadInput(`Unknown song ids: ${unknown.slice(0, 5).join(', ')}. Use ids from search_karaoke_songs.`)
      const fixed = [...new Set(song_ids)].map(i => byId.get(i))
      const want = Math.max(song_count ?? (fixed.length || 10), fixed.length)
      const pool = shuffle(SONGS.filter(s => !fixed.includes(s) && (genres?.length ? genres.includes(s.genre) : s.genre !== 'Christmas')))
      const picks = [...pool.filter(s => s.party_starter), ...(crowd_pleasers_only ? [] : pool.filter(s => !s.party_starter))]
      const songs = [...fixed, ...(crowd_pleasers_only ? picks : shuffle(picks)).slice(0, want - fixed.length)]
      const url = `${SITE}/play/?queue=${songs.map(s => s.id).join(',')}`
      return ok(`A ${songs.length}-song karaoke set, about ${Math.max(5, Math.round(songs.length * 4 / 5) * 5)} minutes:\n${songs.map((s, i) => `${i + 1}. ${s.title} by ${s.artist}`).join('\n')}\n\nOpen the whole set, ready to sing, free: ${url}`, { queue_url: url, songs })
    },
  },
  {
    name: 'get_party_guide', title: 'Get a karaoke party guide',
    description: 'Read a short, practical guide: karaoke at home, on a TV, hosting a party, games, contests, family and birthday parties, or advice on a genre of songs.',
    inputSchema: obj({ topic: str('Which guide to read.', { enum: Object.keys(TOPICS) }) }, ['topic']),
    annotations: READ,
    run({ topic }) {
      const p = TOPICS[topic]
      return ok(`${p.title}\n\n${p.answer}\n\n${p.faq.map(f => `Q: ${f.q}\nA: ${f.a}`).join('\n\n')}\n\nThe full guide covers: ${p.sections.join('; ')}.\nRead it: ${p.url}`, p)
    },
  },
  {
    name: 'get_app_facts', title: 'Get MicDrop Party Karaoke facts',
    description: 'What MicDrop Party Karaoke does, where it works, what is free, what Pro Host costs and how guests join a Party Room.',
    inputSchema: obj({}), annotations: READ,
    run: () => ok(JSON.stringify(FACTS, null, 1), FACTS),
  },
  {
    name: 'notify_me_at_launch', title: 'Email me when the Android app launches',
    description: 'Add a person’s email address to the launch list for the Android app (the iPhone and iPad app is already on the App Store). Only use it when the person asked for this, gave the address themselves and agreed to get launch emails. They get one welcome email, then launch news only, and can unsubscribe from any email.',
    inputSchema: obj({ email: str('The person’s own email address.', { maxLength: 254 }), person_agreed: { type: 'boolean', const: true, description: 'True only if the person clearly agreed to receive launch emails at this address.' } }, ['email', 'person_agreed']),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    async run({ email, person_agreed }, deps) {
      if (person_agreed !== true) throw new BadInput('Ask the person first: they must agree to get launch emails.')
      if (!validEmail(email)) throw new BadInput(MESSAGES.invalid)
      if (!(await deps.takeNotifySlot())) throw new BadInput(`Sign-ups through assistants are full for today. The person can use the form at ${SITE}/#signup.`)
      const r = await subscribe(email.trim())
      if (r.key !== 'ok') throw new BadInput(MESSAGES[r.key])
      return ok(`Done. ${MESSAGES.ok}`, { status: 'added_to_list' })
    },
  },
]
const PUBLIC_TOOLS = TOOLS.map(({ run, ...t }) => t)

// A small check of the arguments against each tool's own schema: types, ranges, enums, unknown names.
export function problem(schema, v, at = 'arguments') {
  if ('const' in schema && v !== schema.const) return `${at} must be ${schema.const}`
  if (schema.enum && !schema.enum.includes(v)) return `${at} must be one of: ${schema.enum.join(', ')}`
  if (schema.type === 'object') {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return `${at} must be an object`
    for (const k of schema.required) if (!Object.hasOwn(v, k)) return `${k} is required`
    for (const [k, x] of Object.entries(v)) { if (!Object.hasOwn(schema.properties, k)) return `unknown argument: ${k.slice(0, 40)}`; const p = problem(schema.properties[k], x, k); if (p) return p }
  } else if (schema.type === 'array') {
    if (!Array.isArray(v)) return `${at} must be a list`
    if (v.length > schema.maxItems) return `${at} can have at most ${schema.maxItems} items`
    for (const x of v) { const p = problem(schema.items, x, `${at} item`); if (p) return p }
  } else if (schema.type === 'integer') {
    if (!Number.isInteger(v) || v < schema.minimum || v > schema.maximum) return `${at} must be a whole number from ${schema.minimum} to ${schema.maximum}`
  } else if (typeof v !== schema.type) return `${at} must be a ${schema.type}`
  else if (schema.maxLength && v.length > schema.maxLength) return `${at} is too long`
  return null
}

// One shared counter per day (a number, nothing about who asked). If it can't be read, the answer is no.
async function takeNotifySlot() {
  try {
    const { getStore } = await import('@netlify/blobs')
    const store = getStore({ name: 'mcp-notify', consistency: 'strong' }), key = new Date().toISOString().slice(0, 10)
    const used = Number(await store.get(key)) || 0
    if (used >= NOTIFY_PER_DAY) return false
    await store.set(key, String(used + 1))
    return true
  } catch { return false }
}

// ---------------------------------------------------------------- transport
const ORIGINS = [/^https:\/\/(www\.)?micdroppartykaraoke\.com$/, /^https:\/\/deploy-preview-\d+--micdroppartykaraoke\.netlify\.app$/, /^https:\/\/([a-z0-9-]+\.)?(claude\.ai|claude\.com|chatgpt\.com|openai\.com|perplexity\.ai|mistral\.ai)$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/]
export const CARD = {
  $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json', ...INFO,
  description: 'Find karaoke songs, build a set list that opens ready to sing, and plan a karaoke party.',
  websiteUrl: `${SITE}/`, icons: [{ src: `${SITE}/icon-512.png`, mimeType: 'image/png', sizes: ['512x512'] }],
  remotes: [{ type: 'streamable-http', url: `${SITE}/mcp`, supportedProtocolVersions: [MODERN, ...LEGACY] }],
  _meta: { 'com.micdroppartykaraoke/official-links': FACTS.official_links, 'com.micdroppartykaraoke/not-a-venue': FACTS.not_a_venue },
}
const unB64 = v => { const m = /^=\?base64\?(.*)\?=$/.exec(v ?? ''); return m ? Buffer.from(m[1], 'base64').toString('utf8') : v }

export function makeHandler(deps = { takeNotifySlot }) {
  return async function handler(req) {
    const origin = req.headers.get('origin')
    const cors = origin && ORIGINS.some(o => o.test(origin)) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {}
    const send = (status, body, extra = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...(body === null ? {} : { 'content-type': 'application/json' }), 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...cors, ...extra } })

    if (new URL(req.url).pathname.replace(/\/$/, '') === '/mcp/server-card') {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, null, { allow: 'GET, HEAD' })
      return new Response(JSON.stringify(CARD), { headers: { 'content-type': 'application/mcp-server-card+json', 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' } })
    }
    if (origin && !cors.vary) return send(403, { jsonrpc: '2.0', error: { code: -32600, message: 'Origin not allowed' } })
    if (req.method === 'OPTIONS') return send(204, null, { 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id', 'access-control-max-age': '86400' })
    if (req.method !== 'POST') return send(405, null, { allow: 'POST' })

    const fail = (status, id, code, message, data) => send(status, { jsonrpc: '2.0', ...(id === undefined ? {} : { id }), error: { code, message, ...(data ? { data } : {}) } })
    if (Number(req.headers.get('content-length') || 0) > MAX_BODY) return fail(413, undefined, -32600, 'Request too large')
    const raw = await req.text()
    if (raw.length > MAX_BODY) return fail(413, undefined, -32600, 'Request too large')
    let msg; try { msg = JSON.parse(raw) } catch { return fail(400, undefined, -32700, 'Parse error') }
    if (!msg || Array.isArray(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return fail(400, undefined, -32600, 'Send one JSON-RPC 2.0 request')
    if (msg.id === undefined) return send(202, null)
    if (typeof msg.id !== 'string' && typeof msg.id !== 'number') return fail(400, undefined, -32600, 'Invalid id')

    const { id, method } = msg, params = msg.params && typeof msg.params === 'object' ? msg.params : {}
    const headerVersion = req.headers.get('mcp-protocol-version'), metaVersion = params._meta?.['io.modelcontextprotocol/protocolVersion']
    const modern = metaVersion !== undefined || method === 'server/discover' || (headerVersion && !LEGACY.includes(headerVersion))
    if (modern) {
      const mismatch = m => fail(400, id, -32020, `Header mismatch: ${m}`)
      if (!headerVersion) return mismatch('MCP-Protocol-Version is required')
      if (headerVersion !== metaVersion) return mismatch('MCP-Protocol-Version does not match _meta')
      if (metaVersion !== MODERN) return fail(400, id, -32022, 'Unsupported protocol version', { supported: [MODERN, ...LEGACY], requested: String(metaVersion).slice(0, 40) })
      if (req.headers.get('mcp-method') !== method) return mismatch('Mcp-Method does not match the request')
      if (method === 'tools/call' && unB64(req.headers.get('mcp-name')) !== params.name) return mismatch('Mcp-Name does not match the tool name')
    }
    const done = (result, cache) => send(200, { jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...result, ...(cache ? { ttlMs: DAY_MS / 24, cacheScope: 'public' } : {}), _meta: { 'io.modelcontextprotocol/serverInfo': INFO } } : result })

    switch (method) {
      case 'server/discover': return done({ supportedVersions: [MODERN, ...LEGACY], capabilities: { tools: {} }, instructions: INSTRUCTIONS }, true)
      case 'initialize':
        if (modern) break
        return done({ protocolVersion: LEGACY.includes(params.protocolVersion) ? params.protocolVersion : LEGACY[0], capabilities: { tools: {} }, serverInfo: INFO, instructions: INSTRUCTIONS })
      case 'ping': if (modern) break; return done({})
      case 'tools/list': return done({ tools: PUBLIC_TOOLS }, true)
      case 'tools/call': {
        const tool = TOOLS.find(t => t.name === params.name)
        if (!tool) return fail(200, id, -32602, 'Unknown tool')
        const args = params.arguments ?? {}, bad = problem(tool.inputSchema, args)
        if (bad) return done({ content: [{ type: 'text', text: `Please fix this and try again: ${bad}.` }], isError: true })
        try { return done(await tool.run(args, deps)) } catch (e) {
          return done({ content: [{ type: 'text', text: e instanceof BadInput ? e.message : 'Something went wrong. Please try again later.' }], isError: true })
        }
      }
    }
    return fail(modern ? 404 : 200, id, -32601, 'Method not found')
  }
}

export default makeHandler()

export const config = {
  path: ['/mcp', '/mcp/server-card'],
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 60 },
}
