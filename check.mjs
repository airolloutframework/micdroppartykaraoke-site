// MicDrop Party Karaoke site checks: `node check.mjs` after `node build.mjs`.
// Internal links and anchors, canonicals, sitemap, robots.txt, JSON-LD structure, the 3 Kings keyword rule,
// the naming rule, unique titles/descriptions, image sizes and alt text, and content word counts.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const OUT = join(ROOT, 'public')
const SITE = JSON.parse(readFileSync(join(ROOT, 'content/site.json'), 'utf8'))
const OFFICIAL = Object.values(SITE.officialLinks).filter(l => l.url)
const errors = [], warns = []
const err = (f, m) => errors.push(`${f}: ${m}`), warn = (f, m) => warns.push(`${f}: ${m}`)
const strip = h => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const slugify = s => s.toLowerCase().replace(/r&b/g, 'rnb').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const files = readdirSync(OUT).filter(f => f.endsWith('.html') && f !== 'player.html')
const html = Object.fromEntries(files.map(f => [f, readFileSync(join(OUT, f), 'utf8')]))
const pathOf = f => (f === 'index.html' ? '/' : '/' + f.replace(/\.html$/, ''))
const fileFor = p => {
  p = p.replace(/\/$/, '') || '/'
  if (p === '/') return 'index.html'
  if (p === '/join' || p.startsWith('/join/')) return existsSync(join(OUT, 'join-app/join.html')) ? 'join-app/join.html' : null
  for (const c of [p.slice(1), p.slice(1) + '.html', p.slice(1) + '/index.html']) if (existsSync(join(OUT, c))) return c
  return null
}
const ids = f => new Set([...(html[f] || '').matchAll(/\sid="([^"]+)"/g)].map(m => m[1]))

// ---------- links
let linkCount = 0
for (const f of files) {
  for (const m of html[f].matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const u = m[1]
    if (/^(https?:|mailto:|data:)/.test(u)) continue
    linkCount++
    const [p, hash] = u.split('#')
    const target = p ? fileFor(p.split('?')[0]) : f
    if (!target) { err(f, `broken link ${u}`); continue }
    if (hash && target.endsWith('.html') && !ids(target).has(hash)) err(f, `missing anchor #${hash} on ${target}`)
  }
}

// ---------- page-level checks
const titles = {}, descs = {}
const sitemap = readFileSync(join(OUT, 'sitemap.xml'), 'utf8')
const smUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
for (const f of files) {
  const h = html[f]
  const title = (h.match(/<title>([^<]*)<\/title>/) || [])[1]
  const desc = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1]
  const canon = (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1]
  const robots = (h.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || ''
  const h1s = [...h.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map(m => strip(m[1]))
  if (!title) err(f, 'no <title>')
  if (!desc) err(f, 'no meta description')
  else if (desc.length < 70 || desc.length > 165) warn(f, `description is ${desc.length} characters (aim for 70 to 160)`)
  if (title && title.length > 65) warn(f, `title is ${title.length} characters: "${title}"`)
  ;(titles[title] ??= []).push(f); (descs[desc] ??= []).push(f)
  if (h1s.length !== 1) err(f, `${h1s.length} H1 headings`)
  for (const t of ['og:title', 'og:description', 'og:image', 'og:url']) if (!h.includes(`property="${t}"`)) err(f, `missing ${t}`)
  if (!h.includes('name="twitter:card"')) err(f, 'missing twitter:card')
  for (const t of ['property="og:image"', 'name="twitter:image"']) if (!h.includes(`${t} content="${SITE.url}${SITE.shareImage}"`)) err(f, `${t} is not ${SITE.shareImage}`)
  const foot = h.split('<footer')[1] || ''
  for (const l of OFFICIAL.filter(l => l.sameAs)) if (!foot.includes(`href="${l.url}"`)) err(f, `footer does not link to the ${l.label}`)
  if (/\{\{|\b3[01]0\+? (karaoke )?(songs|tracks)|\b300\+/.test(h)) err(f, 'an unfilled {{marker}} or an old song count (the songbook has 500+)')
  const indexable = !robots.includes('noindex')
  if (indexable) {
    const want = SITE.url + (pathOf(f) === '/' ? '/' : pathOf(f))
    if (canon !== want) err(f, `canonical ${canon} should be ${want}`)
    if (canon && /\.html$/.test(canon)) err(f, 'canonical ends in .html')
    if (!smUrls.includes(want)) err(f, 'indexable page missing from sitemap')
  }
  for (const m of h.matchAll(/<img\b[^>]*>/g)) {
    if (!/\swidth="\d+"/.test(m[0]) || !/\sheight="\d+"/.test(m[0])) err(f, `img without width/height: ${m[0].slice(0, 80)}`)
    if (!/\salt="/.test(m[0])) err(f, `img without alt: ${m[0].slice(0, 80)}`)
  }
  if (/\bmic ?drop karaoke\b/i.test(h)) err(f, 'NAMING RULE: says "MicDrop Karaoke" or "Mic Drop Karaoke"')
  const words = strip(h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<ol class="song-list">[\s\S]*?<\/ol>/g, ''))
  if (/\b(beer|wine|vodka|tequila|cocktail|drunk|shots?\b(?! of)|booze|alcohol)/i.test(words)) warn(f, 'possible drinking reference: ' + words.match(/.{30}\b(beer|wine|vodka|tequila|cocktail|drunk|shots?|booze|alcohol)\b.{30}/i)?.[0])
}
for (const [t, fs] of Object.entries(titles)) if (fs.length > 1) err(fs.join(', '), `share the title "${t}"`)
for (const [d, fs] of Object.entries(descs)) if (fs.length > 1) err(fs.join(', '), `share a description`)
for (const u of smUrls) if (!u.startsWith(SITE.url) || !fileFor(u.slice(SITE.url.length) || '/')) err('sitemap.xml', `URL has no page: ${u}`)

// ---------- 3 Kings: main keyword in title, H1 and slug (content pages)
const kings = []
for (const md of readdirSync(join(ROOT, 'content')).filter(f => f.endsWith('.md') && !f.startsWith('_'))) {
  const fm = Object.fromEntries([...readFileSync(join(ROOT, 'content', md), 'utf8').replace(/\r/g, '').split('---')[1].matchAll(/^(\w+):\s*(.*)$/gm)].map(m => [m[1], m[2].trim()]))
  if (!fm.keyword) continue
  const f = fm.slug ? fm.slug + '.html' : 'index.html', h = html[f]
  const title = strip((h.match(/<title>([^<]*)<\/title>/) || [])[1]).toLowerCase()
  const h1 = strip((h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1]).toLowerCase()
  const kw = fm.keyword.toLowerCase()
  const ok = { title: title.includes(kw), h1: h1.includes(kw), slug: fm.slug === slugify(kw) }
  kings.push(`${fm.keyword.padEnd(22)} title ${ok.title ? 'yes' : 'NO'}  H1 ${ok.h1 ? 'yes' : 'NO'}  URL ${ok.slug ? 'yes' : 'NO'}`)
  for (const [k, v] of Object.entries(ok)) if (!v) err(f, `main keyword "${fm.keyword}" missing from the ${k}`)
  // "50 Picks" in a song page's title, description or opening must be the number of songs really on the page
  if (fm.layout === 'songs') {
    const shown = (h.match(/<li class="song"/g) || []).length, say = fm.title.match(/: .*?\b(\d+)\b/)?.[1]
    if (say && +say !== shown) err(f, `the title says ${say} songs, the page has ${shown}`)
  }
  if (fm.layout === 'article') {
    const words = strip(h.split('<article class="prose">')[1].split('</article>')[0]).split(' ').length + strip(h.match(/<div class="answer">([\s\S]*?)<\/div>/)[1]).split(' ').length
    kings[kings.length - 1] += `  ${words} words`
    if (words < 900 || words > 1500) warn(f, `${words} words (aim for 900 to 1,500)`)
    const faqN = (h.match(/<details>/g) || []).length
    if (faqN < 4 || faqN > 6) err(f, `${faqN} FAQ questions (want 4 to 6)`)
    if (!h.includes('class="byline"')) err(f, 'no author line'); if (!h.includes('class="crumbs"')) err(f, 'no breadcrumb'); if (h.includes('id="signup"')) err(f, 'the sign-up form belongs on the home page only')
  }
}

// ---------- robots.txt
const robots = readFileSync(join(OUT, 'robots.txt'), 'utf8').replace(/\r/g, '')
robots.split('\n').forEach((l, i) => { if (l && !l.startsWith('#') && !/^(User-agent|Allow|Disallow|Sitemap|Crawl-delay):\s*\S+/.test(l)) err('robots.txt', `line ${i + 1} is not a valid directive: ${l}`) })
if (/^Disallow:\s*\/\s*$/m.test(robots)) err('robots.txt', 'blocks the whole site')
if (!robots.includes(`Sitemap: ${SITE.url}/sitemap.xml`)) err('robots.txt', 'no Sitemap line')
for (const b of ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'PerplexityBot', 'Google-Extended', 'Applebot', 'Bingbot']) if (!robots.includes(`User-agent: ${b}\nAllow: /`)) err('robots.txt', `${b} is not explicitly allowed`)

// ---------- JSON-LD structure (Google's required and recommended properties)
const schemaReport = {}
const need = (f, node, props, level = err) => { for (const p of props) { const v = p.split('.').reduce((o, k) => (o == null ? o : Array.isArray(o) ? o[0]?.[k] : o[k]), node); if (v == null || v === '' || (Array.isArray(v) && !v.length)) level(f, `${node['@type']} ${node['@id'] || ''} is missing ${p}`) } }
for (const f of files) {
  const blocks = [...html[f].matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  if (!blocks.length) { err(f, 'no JSON-LD'); continue }
  for (const b of blocks) {
    let data; try { data = JSON.parse(b[1]) } catch (e) { err(f, `JSON-LD does not parse: ${e.message}`); continue }
    if (data['@context'] !== 'https://schema.org') err(f, 'JSON-LD @context should be https://schema.org')
    const g = data['@graph'] || [data], idset = new Set(g.map(n => n['@id']).filter(Boolean))
    schemaReport[f] = g.map(n => n['@type']).join(', ')
    const refs = JSON.stringify(g).matchAll(/\{"@id":"([^"]+)"\}/g)
    for (const r of refs) if (!idset.has(r[1])) err(f, `JSON-LD reference ${r[1]} is not defined on the page`)
    for (const n of g) {
      if (['Organization', 'Brand', 'SoftwareApplication'].includes(n['@type'])) for (const l of OFFICIAL.filter(l => l.sameAs)) if (!n.sameAs?.includes(l.url)) err(f, `${n['@type']} sameAs is missing the ${l.label}`)
      switch (n['@type']) {
        case 'Organization': need(f, n, ['name', 'url', 'logo.url', 'email']); break
        case 'WebSite': need(f, n, ['name', 'url']); break
        case 'SoftwareApplication':
          need(f, n, ['name', 'operatingSystem', 'applicationCategory', 'offers.price', 'offers.priceCurrency'])
          if (!n.aggregateRating && !n.review) warn(f, 'SoftwareApplication has no rating or review (on purpose): Google shows no app rich result until real reviews exist')
          break
        case 'VideoObject': need(f, n, ['name', 'description', 'thumbnailUrl', 'uploadDate']); need(f, n, ['contentUrl', 'duration'], warn)
          if (n.uploadDate && !/\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?([+-]\d\d:\d\d|Z)/.test(n.uploadDate)) warn(f, `VideoObject ${n.name} uploadDate has no time zone`); break
        case 'FAQPage': need(f, n, ['mainEntity']); for (const q of n.mainEntity || []) { if (q['@type'] !== 'Question' || !q.name || !q.acceptedAnswer?.text) err(f, 'FAQPage question is incomplete') } break
        case 'HowTo': need(f, n, ['name', 'step']); for (const s of n.step || []) if (!s.text) err(f, 'HowTo step without text'); break
        case 'BreadcrumbList': (n.itemListElement || []).forEach((it, i) => { if (it.position !== i + 1 || !it.name || !it.item) err(f, 'BreadcrumbList item incomplete') }); break
        case 'Article': need(f, n, ['headline', 'image', 'author', 'datePublished', 'dateModified', 'publisher']); if (n.headline?.length > 110) warn(f, 'Article headline over 110 characters'); break
        case 'ItemList': need(f, n, ['name', 'numberOfItems', 'itemListElement']); if (n.numberOfItems !== n.itemListElement.length || n.itemListElement.length !== (html[f].match(/<li class="song"/g) || []).length) err(f, 'ItemList does not match the songs on the page'); break
        case 'WebApplication': need(f, n, ['name', 'url', 'offers.price', 'browserRequirements']); break
        case 'Person': need(f, n, ['name', 'url']); break
      }
    }
  }
}

// ---------- song links: every Sing it, set and night link must open something at /play/
const feed = JSON.parse(readFileSync(join(OUT, 'api/songs.json'), 'utf8')), songIds = new Set(feed.songs.map(s => s.id))
const nights = new Set(feed.genres.map(g => g.toLowerCase().replace(/&/g, '').replace(/[^a-z0-9]+/g, '-')))
let songLinks = 0
for (const f of files) for (const m of html[f].matchAll(/"\/play\/\?(song|queue|night|game)=([^"]+)"/g)) {
  songLinks++
  const ok = m[1] === 'song' || m[1] === 'queue' ? m[2].split(',').every(i => songIds.has(i)) : m[1] === 'night' ? nights.has(m[2]) : ['roulette', 'showdown'].includes(m[2])
  if (!ok) err(f, `play link opens nothing: ${m[0]}`)
}
JSON.parse(readFileSync(join(OUT, '.well-known/ai-catalog.json'), 'utf8')); JSON.parse(readFileSync(join(OUT, 'api/facts.json'), 'utf8'))

// ---------- the official links and the "not a venue" line, everywhere assistants look
for (const f of ['about.html', 'about.md', 'llms.txt', 'llms-full.txt', 'api/facts.json', '.well-known/mcp/server-card.json', '.well-known/ai-catalog.json']) {
  const s = readFileSync(join(OUT, f), 'utf8')
  if (!s.includes(SITE.notAVenue)) err(f, 'the "not a karaoke venue" line is missing')
  for (const l of OFFICIAL) if (!s.includes(l.url)) err(f, `official link missing: ${l.label}`)
}
const card = JSON.parse(readFileSync(join(OUT, '.well-known/mcp/server-card.json'), 'utf8')), reg = JSON.parse(readFileSync(join(ROOT, 'server.json'), 'utf8'))
if (reg.name !== card.name || reg.version !== card.version || reg.remotes[0].url !== card.remotes[0].url || reg.remotes[0].type !== 'streamable-http') err('server.json', 'does not match the MCP server card')
if (!/^v=MCPv1; k=ed25519; p=[A-Za-z0-9+/]{43}=\n$/.test(readFileSync(join(OUT, '.well-known/mcp-registry-auth'), 'utf8'))) err('.well-known/mcp-registry-auth', 'is not a valid MCP Registry proof line')
if (statSync(join(OUT, 'og-image.png')).size > 1e6) err('og-image.png', 'is over 1 MB')

// ---------- discovery files present
for (const f of ['robots.txt', 'sitemap.xml', 'llms.txt', 'llms-full.txt', 'site.webmanifest', '_redirects', '_headers', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'og-image.png', `${SITE.indexnowKey}.txt`, 'player.html', 'join-app/join.html'])
  if (!existsSync(join(OUT, f))) err(f, 'missing')
const redirects = readFileSync(join(OUT, '_redirects'), 'utf8')
for (const r of ['/support.html   /support   301', '/privacy.html   /privacy   301', '/join     /join-app/join.html  200', '/join/*   /join-app/join.html  200']) if (!redirects.includes(r)) err('_redirects', `missing rule: ${r}`)
if (/frame|X-Frame/i.test(readFileSync(join(OUT, '_headers'), 'utf8').replace(/^#.*$/gm, ''))) err('_headers', 'adds a framing header: the apps frame /player.html')
for (const l of readFileSync(join(OUT, 'llms.txt'), 'utf8').matchAll(/\]\((https:\/\/micdroppartykaraoke\.com[^)]*)\)/g)) if (!fileFor(l[1].slice(SITE.url.length) || '/')) err('llms.txt', `link has no page: ${l[1]}`)
for (const m of readFileSync(join(OUT, 'llms.txt'), 'utf8').matchAll(/Markdown: https:\/\/micdroppartykaraoke\.com\/(\S+)/g)) if (!existsSync(join(OUT, m[1]))) err('llms.txt', `mirror missing: ${m[1]}`)

console.log(`Checked ${files.length} pages and ${linkCount} internal links, ${songLinks} play links.\n`)
console.log('3 Kings (main keyword in title, H1, URL):\n  ' + kings.join('\n  ') + '\n')
console.log('JSON-LD types per page:\n' + Object.entries(schemaReport).map(([f, t]) => `  ${f}: ${t}`).join('\n') + '\n')
if (warns.length) console.log(`Warnings (${warns.length}):\n  ` + [...new Set(warns)].join('\n  ') + '\n')
if (errors.length) { console.log(`ERRORS (${errors.length}):\n  ` + errors.join('\n  ')); process.exit(1) }
console.log('No errors.')
