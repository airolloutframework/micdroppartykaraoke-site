// MicDrop Party Karaoke site builder. No dependencies: `node build.mjs`.
// Reads content/*.md (page words), content/site.json, content/guides.json and templates/*.html,
// and writes the finished site into public/. player.html, join-app/, play/ and remote/ in public/ are never touched.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, rmSync, copyFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const ROOT = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const P = (...a) => join(ROOT, ...a)
const read = f => readFileSync(P(f), 'utf8')
const SITE = JSON.parse(read('content/site.json'))
const GUIDES = JSON.parse(read('content/guides.json'))
const URL0 = SITE.url
// Official links: one list, content/site.json "officialLinks". A link with an empty url is shown nowhere.
const LINKS = Object.entries(SITE.officialLinks).filter(([, l]) => l.url).map(([key, l]) => ({ key, ...l }))
const APP_STORE = SITE.officialLinks.appStore.url
const SAME_AS = LINKS.filter(l => l.sameAs).map(l => l.url)
const SHARE_IMAGE = URL0 + SITE.shareImage
// Words any page in content/ can use: {{notAVenue}}, {{officialLinks}} and {{link.youtube}}, {{link.appStore}}...
const fill = s => s.replaceAll('{{notAVenue}}', SITE.notAVenue)
  .replaceAll('{{officialLinks}}', [`- [Website](${URL0}/): The home page.`, `- [Play in your browser](${URL0}/play/): Free, no download, no sign-up.`, ...LINKS.map(l => `- [${l.label}](${l.url}): ${l.note}`)].join('\n'))
  .replace(/\{\{link\.(\w+)\}\}/g, (m, k) => SITE.officialLinks[k]?.url || (() => { throw new Error(`${m}: no such link in content/site.json`) })())
// The Songbook: titles and artists only, never lyrics. Refresh with tools/sync-songs.mjs.
const BOOK = JSON.parse(read('content/songs.json'))
const SONGS = BOOK.songs.map(([id, title, artist, g, starter]) => ({ id, title, artist, genre: BOOK.genres[g], starter: starter === 1 }))
const nightSlug = g => g.toLowerCase().replace(/&/g, '').replace(/[^a-z0-9]+/g, '-')   // same rule as the app's src/play/links.ts
const singUrl = id => `/play/?song=${id}`
const starters = SONGS.filter(s => s.starter)
const HOUSE_SET = ['sweet-caroline-neil-diamond', 'dancing-queen-abba', 'don-t-stop-believin-journey'].map(id => SONGS.find(s => s.id === id))
const NAME = SITE.name
const OUT = P('public')
const BUILD_DATE = SITE.buildDate

// ---------------------------------------------------------------- helpers
const esc = s => String(s).replace(/&(?!#?\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const strip = h => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, '’').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim()
const slugify = s => strip(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const abs = slug => (slug ? `${URL0}/${slug}` : `${URL0}/`)
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 10)
const write = (f, s) => { mkdirSync(join(OUT, f, '..'), { recursive: true }); writeFileSync(join(OUT, f), s) }

// ---------------------------------------------------------------- tiny Markdown
function inline(s) {
  return s
    .replace(/`([^`]+)`/g, (_, c) => `<code>${esc(c)}</code>`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => /^https?:/.test(u) && !u.startsWith(URL0) ? `<a href="${u}" rel="noopener" target="_blank">${t}</a>` : `<a href="${u.replace(URL0, '')}">${t}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/&(?!#?\w+;)/g, '&amp;')
}
export function md(src) {
  const L = src.replace(/\r/g, '').split('\n'), out = []
  let i = 0
  const isBlockStart = l => /^(#{1,6} |> |[-*] |\d+\. |\||<|---\s*$)/.test(l)
  while (i < L.length) {
    let l = L[i]
    if (!l.trim()) { i++; continue }
    let m
    if ((m = l.match(/^(#{1,6}) (.*?)(?: \{#([\w-]+)\})?\s*$/))) {
      const lvl = m[1].length, id = m[3] || slugify(m[2])
      out.push(`<h${lvl} id="${id}">${inline(m[2])}</h${lvl}>`); i++; continue
    }
    if (/^---\s*$/.test(l)) { out.push('<hr>'); i++; continue }
    if (l.startsWith('<')) { const b = []; while (i < L.length && L[i].trim()) b.push(L[i++]); out.push(b.join('\n')); continue }
    if (l.startsWith('> ') || l === '>') { const b = []; while (i < L.length && /^>/.test(L[i])) b.push(L[i++].replace(/^> ?/, '')); out.push(`<blockquote>${md(b.join('\n'))}</blockquote>`); continue }
    if (l.startsWith('|')) {
      const rows = []; while (i < L.length && L[i].startsWith('|')) rows.push(L[i++])
      const cells = r => r.replace(/^\||\|\s*$/g, '').split('|').map(c => c.trim())
      const head = cells(rows[0]), body = rows.slice(2).map(cells)
      out.push(`<div class="table-scroll"><table><thead><tr>${head.map(h => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`)
      continue
    }
    if ((m = l.match(/^([-*]|\d+\.) /))) {
      const ordered = /\d/.test(m[1]), items = []
      while (i < L.length && (/^([-*]|\d+\.) /.test(L[i]) || (/^ {2,}\S/.test(L[i]) && items.length))) {
        if (/^ {2,}\S/.test(L[i])) items[items.length - 1] += ' ' + L[i].trim(); else items.push(L[i].replace(/^([-*]|\d+\.) /, ''))
        i++
      }
      const tag = ordered ? 'ol' : 'ul'
      out.push(`<${tag}>${items.map(t => `<li>${inline(t)}</li>`).join('')}</${tag}>`); continue
    }
    const b = []; while (i < L.length && L[i].trim() && !(b.length && isBlockStart(L[i]))) b.push(L[i++])
    out.push(`<p>${inline(b.join(' '))}</p>`)
  }
  return out.join('\n')
}

function parsePage(file) {
  const raw = fill(read(`content/${file}`).replace(/\r/g, ''))
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!m) throw new Error(`${file}: missing front matter`)
  const fm = {}
  for (const line of m[1].split('\n')) { const k = line.match(/^(\w+):\s*(.*)$/); if (k) fm[k[1]] = k[2].trim() }
  let body = m[2]
  // FAQ: "## FAQ" (or "## Frequently asked questions ...") then "### Question" blocks
  const faq = []
  const fm2 = body.match(/\n## (FAQ|Frequently asked questions)[^\n]*\n([\s\S]*?)(?=\n## |\s*$)/i)
  if (fm2) {
    for (const blk of fm2[2].split(/\n### /).slice(1)) {
      const [q, ...a] = blk.split('\n'); faq.push({ q: q.trim(), a: md(a.join('\n').trim()) })
    }
    body = body.replace(fm2[0], '\n')
  }
  // The opening answer: everything before the first "## " heading
  const first = body.search(/\n## /)
  // (the guides page has no "## " heading at all: its whole intro is the answer)
  const allLead = first < 0 && fm.layout === 'guides'
  const lead = first > 0 ? body.slice(0, first).trim() : allLead ? body.trim() : ''
  const rest = first > 0 ? body.slice(first) : allLead ? '' : body
  return { file, ...fm, lead, leadHtml: lead ? md(lead) : '', bodyMd: rest.trim(), bodyHtml: md(rest), faq, raw: body }
}

// ---------------------------------------------------------------- load pages
const pages = readdirSync(P('content')).filter(f => f.endsWith('.md') && !f.startsWith('_')).map(parsePage)
const bySlug = Object.fromEntries(pages.map(p => [p.slug ?? '', p]))
for (const p of pages) {
  p.slug = p.slug ?? ''
  p.url = abs(p.slug)
  p.path = p.slug ? `/${p.slug}` : '/'
  p.index = p.noindex !== 'true' && p.layout !== 'notfound'
}

// Hand-picked lists (women, easy, funny...) are ids in content/lists.json, in the order they are shown.
const PICKS = JSON.parse(read('content/lists.json'))
for (const [k, ids] of Object.entries(PICKS)) {
  const bad = ids.filter((id, i) => !SONGS.some(s => s.id === id) || ids.indexOf(id) !== i)
  if (bad.length) throw new Error(`content/lists.json "${k}": not in content/songs.json, or listed twice: ${bad.join(', ')}`)
}
const listOf = p => (p.list === 'starters' ? starters : PICKS[p.list] ? PICKS[p.list].map(id => SONGS.find(s => s.id === id)) : SONGS.filter(s => s.genre === p.list))
const songPages = pages.filter(p => p.layout === 'songs')
const pageForGenre = Object.fromEntries(songPages.map(p => [p.list, p]))
const pickPages = Object.keys(PICKS).map(k => pageForGenre[k] ?? (() => { throw new Error(`content/lists.json "${k}" has no page`) })())
// Every *Song Title* in a song page or its FAQ must be in the Songbook, so the copy never promises a missing song
{
  const known = new Set(SONGS.flatMap(s => [s.title, s.title.replace(/!$/, '')]))
  for (const p of songPages) for (const m of p.raw.matchAll(/(?<!\*)\*([^*\n]+)\*(?!\*)/g)) if (!known.has(m[1])) throw new Error(`${p.file}: "${m[1]}" is not in content/songs.json`)
}

// ---------------------------------------------------------------- assets (hashed css/js)
for (const d of ['css', 'js']) rmSync(join(OUT, d), { recursive: true, force: true })
const css = read('src/css/tiles.css') + read('src/css/site.css'), js = read('src/js/site.js'), ajs = read('src/js/analytics.js')
const CSS = `/css/site.${hash(css)}.css`, JS = `/js/site.${hash(js)}.js`, AJS = `/js/analytics.${hash(ajs)}.js`
write(CSS, css); write(JS, js); write(AJS, ajs)

// ---------------------------------------------------------------- schema
const ORG = {
  '@type': 'Organization', '@id': `${URL0}/#org`, name: SITE.org, url: `${URL0}/`,
  logo: { '@type': 'ImageObject', url: `${URL0}/img/logo-512.png`, width: 512, height: 512 },
  email: SITE.email, contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: SITE.email, availableLanguage: 'English' },
  brand: { '@id': `${URL0}/#brand` }, sameAs: SAME_AS,
}
const BRAND = { '@type': 'Brand', '@id': `${URL0}/#brand`, name: NAME, logo: `${URL0}/img/logo-512.png`, slogan: 'The karaoke party app that turns any room into a stage', disambiguatingDescription: SITE.notAVenue, sameAs: SAME_AS }
const WEBSITE = { '@type': 'WebSite', '@id': `${URL0}/#website`, name: NAME, alternateName: 'MicDrop', url: `${URL0}/`, inLanguage: 'en-US', publisher: { '@id': `${URL0}/#org` } }
const APP = {
  '@type': 'SoftwareApplication', '@id': `${URL0}/#app`, name: NAME, url: `${URL0}/`,
  applicationCategory: 'EntertainmentApplication', applicationSubCategory: 'Karaoke', operatingSystem: 'iOS, iPadOS, Web', installUrl: APP_STORE,
  description: SITE.appDescription, disambiguatingDescription: SITE.notAVenue, image: SHARE_IMAGE, sameAs: SAME_AS,
  author: { '@id': `${URL0}/#org` }, publisher: { '@id': `${URL0}/#org` },
  featureList: SITE.featureList,
  offers: [
    { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'USD', description: 'The free version, in the browser now: full songbook and queue, Roulette, Showdown, Party Rooms for up to 4 guests.', url: `${URL0}/play/` },
    { '@type': 'Offer', name: 'Pro Host', price: '4.99', priceCurrency: 'USD', description: 'Pro Host: a one-time in-app purchase that unlocks every host feature. Not a subscription.', url: APP_STORE },
  ],
}
// Same @id as the node on /play/ itself, so machines join the two
const WEBAPP = {
  '@type': 'WebApplication', '@id': `${URL0}/play/#app`, name: NAME, url: `${URL0}/play/`, applicationCategory: 'EntertainmentApplication', applicationSubCategory: 'Karaoke',
  operatingSystem: 'Any', browserRequirements: 'Requires JavaScript and a current web browser', isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, publisher: { '@id': `${URL0}/#org` },
}
const itemListLd = p => ({
  '@type': 'ItemList', '@id': `${p.url}#songs`, name: strip(p.h1), numberOfItems: listOf(p).length, itemListOrder: 'https://schema.org/ItemListUnordered',
  itemListElement: listOf(p).map((s, i) => ({ '@type': 'ListItem', position: i + 1, url: URL0 + singUrl(s.id), item: { '@type': 'MusicRecording', name: s.title, byArtist: { '@type': 'MusicGroup', name: s.artist } } })),
})
const PERSON = { '@type': 'Person', '@id': `${URL0}/about#steve`, name: SITE.author, url: `${URL0}/about`, worksFor: { '@id': `${URL0}/#org` } }
// Song pages sit under the best-songs hub
const trail = p => (!p.slug ? [] : p.layout === 'songs' && p.list !== 'starters' ? [pageForGenre.starters, p] : [p])
const crumbsLd = p => ({
  '@type': 'BreadcrumbList', '@id': `${p.url}#breadcrumb`,
  itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${URL0}/` }, ...trail(p).map((t, i) => ({ '@type': 'ListItem', position: i + 2, name: t.crumb, item: t.url }))],
})
const faqLd = p => p.faq.length ? { '@type': 'FAQPage', '@id': `${p.url}#faq`, mainEntity: p.faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: strip(f.a) } })) } : null
function howtoLd(p) {
  if (!p.howto) return null
  const re = new RegExp(`\\n## ${p.howto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^\\n]*\\n([\\s\\S]*?)(?=\\n## |$)`)
  const sec = ('\n' + p.bodyMd).match(re)
  if (!sec) throw new Error(`${p.file}: howto section "${p.howto}" not found`)
  const steps = [...sec[1].matchAll(/^\d+\. \*\*(.+?)\*\*\s*(.*)$/gm)].map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s[1].replace(/[.:]$/, ''), text: strip(inline(s[2])), url: `${p.url}#${slugify(p.howto)}` }))
  if (steps.length < 2) throw new Error(`${p.file}: howto needs numbered "**Step.** text" items`)
  return { '@type': 'HowTo', '@id': `${p.url}#howto`, name: strip(p.howtoName || p.howto), description: strip(p.description), totalTime: p.howtoTime || undefined, step: steps, image: SHARE_IMAGE }
}
const HERO_VIDEO = {
  '@type': 'VideoObject', '@id': `${URL0}/#hero-video`, name: `${NAME}: party night loop`,
  description: 'A short, silent loop of friends singing karaoke at home in front of a TV. AI-generated footage used as the website background.',
  thumbnailUrl: [SITE.hero.poster], uploadDate: SITE.hero.uploadDate, duration: 'PT10S', contentUrl: SITE.hero.mp4_1080, publisher: { '@id': `${URL0}/#org` },
}
const PROMO_VIDEO = {
  '@type': 'VideoObject', '@id': `${URL0}/#promo`, name: SITE.promo.name, description: SITE.promo.description,
  thumbnailUrl: [`${URL0}/img/promo.jpg`], uploadDate: SITE.promo.uploadDate, duration: SITE.promo.duration, contentUrl: URL0 + SITE.promo.mp4_1080,
  embedUrl: `${URL0}/#promo`, inLanguage: 'en-US', publisher: { '@id': `${URL0}/#org` },
}
const guideVideoLd = g => ({
  '@type': 'VideoObject', '@id': `${URL0}/guides#${g.id}`, name: `${g.title}: ${NAME} guide`, description: g.description + ' ' + g.steps.join(' '),
  thumbnailUrl: [`${URL0}/img/${g.poster}.jpg`], uploadDate: g.uploadDate, duration: g.duration, contentUrl: SITE.guideBase + g.file + '.mp4',
  embedUrl: `${URL0}/guides#${g.id}`, transcript: g.transcript, inLanguage: 'en-US', publisher: { '@id': `${URL0}/#org` },
})

function graph(p) {
  const nodes = [ORG, BRAND, WEBSITE]
  const page = {
    '@type': p.schemaType || (p.layout === 'article' ? 'WebPage' : 'WebPage'), '@id': `${p.url}#webpage`, url: p.url, name: strip(p.title), description: p.description,
    isPartOf: { '@id': `${URL0}/#website` }, inLanguage: 'en-US', breadcrumb: { '@id': `${p.url}#breadcrumb` }, dateModified: p.updated,
  }
  if (p.layout === 'home') { nodes.push(APP, WEBAPP, PROMO_VIDEO, HERO_VIDEO); page.about = { '@id': `${URL0}/#app` }; page.primaryImageOfPage = SHARE_IMAGE; page.video = [{ '@id': `${URL0}/#promo` }, { '@id': `${URL0}/#hero-video` }] }
  nodes.push(page); if (p.layout !== 'notfound') nodes.push(crumbsLd(p)); else delete page.breadcrumb
  if (p.layout === 'songs') { page['@type'] = 'CollectionPage'; page.mainEntity = { '@id': `${p.url}#songs` }; page.author = { '@id': `${URL0}/about#steve` }; page.datePublished = p.published; nodes.push(PERSON, WEBAPP, itemListLd(p)) }
  if (p.layout === 'article') {
    nodes.push(PERSON, {
      '@type': 'Article', '@id': `${p.url}#article`, headline: strip(p.h1), description: p.description, image: SHARE_IMAGE,
      author: { '@id': `${URL0}/about#steve` }, publisher: { '@id': `${URL0}/#org` }, datePublished: p.published || p.updated, dateModified: p.updated,
      mainEntityOfPage: { '@id': `${p.url}#webpage` }, about: { '@id': `${URL0}/#app` }, keywords: p.keyword, inLanguage: 'en-US',
    })
    nodes.push(APP, WEBAPP)
  }
  if (p.layout === 'guides') { nodes.push(APP); for (const g of GUIDES) nodes.push(guideVideoLd(g)) }
  if (p.slug === 'about') { nodes.push(APP); page.about = page.mainEntity = { '@id': `${URL0}/#app` } }
  if (p.slug === 'about') nodes.push({ ...PERSON, description: 'Builds MicDrop Party Karaoke under the developer name Blair Apps.' })
  const f = faqLd(p); if (f) nodes.push(f)
  const h = howtoLd(p); if (h) nodes.push(h)
  // de-duplicate by @id
  const seen = new Set(), list = nodes.filter(n => !n['@id'] || (!seen.has(n['@id']) && seen.add(n['@id'])))
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': list }).replace(/</g, '\\u003c')
}

// ---------------------------------------------------------------- shared parts
const ICON = (w, cls = '', alt = '') => `<img src="/img/icon-${[80, 160, 320, 560].find(x => x >= w * 2) || 560}.webp" width="${w}" height="${w}" alt="${alt}"${cls ? ` class="${cls}"` : ''}>`
const NAV = SITE.nav
// The title: the full name, on every page, and always the way home
const BRANDMARK = `<a class="brand" href="/" aria-label="${NAME} home">${ICON(40)}<b>MicDrop <span>Party Karaoke</span></b></a>`
function header(p) {
  const links = NAV.map(n => `<a href="${n.href}"${n.href === p.path ? ' aria-current="page"' : ''}>${n.label}</a>`).join('')
  return `<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap">
  ${BRANDMARK}
  <nav class="nav" aria-label="Main">${links}</nav>
  <a class="btn-join" href="/join" aria-label="Join a party"><span>Join<i> a party</i></span></a>
  <a class="btn-mini" href="/play/" data-play="header" aria-label="Play now"><span>Play<i> now</i></span></a>
  <details class="menu"><summary aria-label="Menu"><i></i><i></i><i></i></summary><nav aria-label="Menu">${links}</nav></details>
</div></header>`
}
const FOOT_LABEL = { appStore: 'App Store' }
const FOOT_ICON = {
  youtube: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="#FFD27A" stroke-width="2"/><path d="M9.8 7.9v8.2l6.4-4.1z" fill="#FFD27A"/></svg>',
  appStore: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="6" y="1.5" width="12" height="21" rx="3" fill="none" stroke="#22E4FF" stroke-width="2"/><path d="M12 7v7m-3-3 3 3 3-3" fill="none" stroke="#22E4FF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
}
function footer() {
  const col = (t, items) => `<div><h2>${t}</h2><ul>${items.map(([h, l]) => `<li><a href="${h}">${l}</a></li>`).join('')}</ul></div>`
  // "Analytics choices" opens the opt-out panel (src/js/analytics.js); without JavaScript it goes to the privacy section.
  return `<footer class="foot"><div class="wrap">
  <div class="foot-grid">
    <div>${BRANDMARK}
      <p style="margin-top:12px">${NAME} turns any room into a karaoke stage, with party games and Party Rooms guests join from their phones. Made by ${SITE.org}.</p>
      <p><a href="mailto:${SITE.email}">${SITE.email}</a></p>
      <ul class="foot-official" aria-label="Official links">${LINKS.filter(l => l.sameAs).map(l => `<li><a href="${l.url}" rel="me">${FOOT_ICON[l.key] ?? ''}${FOOT_LABEL[l.key] ?? l.label}</a></li>`).join('')}</ul></div>
    ${col('Party guides', [['/karaoke-at-home', 'Karaoke at home'], ['/karaoke-on-tv', 'Karaoke on TV'], ['/karaoke-party', 'Host a karaoke party'], ['/karaoke-party-games', 'Karaoke party games'], ['/karaoke-roulette', 'Karaoke Roulette'], ['/karaoke-contest', 'Karaoke contest'], ['/family-karaoke', 'Family karaoke'], ['/karaoke-birthday-party', 'Karaoke birthday party']])}
    ${col('Song lists', [pageForGenre.starters, ...pickPages, ...BOOK.genres.map(g => pageForGenre[g])].map(p => [p.path, p.crumb]))}
    ${col('The app', [['/play/', 'Play now in your browser'], ['/join', 'Join a party'], ['/guides', 'Video guides'], ['/#features', 'Features'], ['/#pricing', 'Free vs Pro Host'], [APP_STORE, 'iPhone and iPad app'], ['/#signup', 'Android launch list']])}
    ${col('About', [['/about', 'About'], ['/support', 'Support'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/delete-account', 'Delete account'], ['/sound-credits', 'Sound credits'], ['/press', 'Press kit'], ['/llms.txt', 'For AI assistants']])}
  </div>
  <p><a class="ac-link" href="/privacy#9-website-analytics" data-analytics-choices>Analytics choices</a></p>
  <p class="legal">© 2026 ${SITE.org}. ${NAME} plays karaoke videos through YouTube’s official player, so ads may play for people without YouTube Premium. ${NAME} does not host any music or video and is not affiliated with or endorsed by YouTube or Google. YouTube is a trademark of Google LLC.</p>
</div></footer>`
}
const signup = () => read('templates/signup.html').replaceAll('{{appStore}}', APP_STORE)
const faqHtml = p => p.faq.length ? `<div class="faq">${p.faq.map(f => `<details><summary>${inline(f.q)}</summary><div class="ans">${f.a}</div></details>`).join('')}</div>` : ''

function shell(p, main) {
  const title = p.title, desc = p.description
  const robots = p.index ? 'index, follow, max-image-preview:large, max-video-preview:-1' : 'noindex, follow'
  const preload = p.layout === 'home' ? `<link rel="preload" as="image" href="/img/hero-poster-720.webp" imagesrcset="/img/hero-poster-720.webp 720w, /img/hero-poster-1280.webp 1280w, /img/hero-poster-1920.webp 1920w" imagesizes="100vw" fetchpriority="high">` : ''
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${robots}">
${p.layout === 'notfound' ? '' : `<link rel="canonical" href="${p.url}">\n`}<meta name="theme-color" content="#0F172A">
<meta name="author" content="${['article', 'songs'].includes(p.layout) ? `${SITE.author}, ${SITE.org}` : SITE.org}">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
${p.index ? `<link rel="alternate" type="text/markdown" href="${p.slug ? `/${p.slug}.md` : '/index.md'}" title="Markdown version">` : ''}
<link rel="preload" href="/fonts/unbounded.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
${preload}
<link rel="stylesheet" href="${CSS}">
<meta property="og:type" content="${p.layout === 'article' ? 'article' : 'website'}">
<meta property="og:site_name" content="${NAME}">
<meta property="og:title" content="${esc(p.ogTitle || title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${p.url}">
<meta property="og:image" content="${SHARE_IMAGE}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${NAME}: the karaoke party app that turns any room into a stage">
<meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(p.ogTitle || title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${SHARE_IMAGE}">
<script type="application/ld+json">${graph(p)}</script>
<script>document.documentElement.classList.add('js');if(location.hash)document.documentElement.classList.add('full-layout')</script>
${p.layout === 'notfound' ? '' : `<script src="${AJS}" defer></script>
`}<script src="${JS}" defer></script>
</head>
<body class="${p.layout}">
${header(p)}
<main id="main">
${main}
</main>
${p.layout === 'notfound' ? footer().replace(' data-analytics-choices', '') : footer()}
</body>
</html>
`
}

const crumbsHtml = p => `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li>${trail(p).slice(0, -1).map(t => `<li><a href="${t.path}">${esc(t.crumb)}</a></li>`).join('')}<li aria-current="page">${esc(p.crumb)}</li></ol></nav>`
const fmtDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
const byline = p => `<p class="byline">${ICON(36)}<span>By <b>${SITE.author}</b>, ${SITE.org}</span><span>Last updated <time datetime="${p.updated}">${fmtDate(p.updated)}</time></span></p>`
const relatedHtml = (p, title = 'Keep the party going') => {
  const rel = (p.related || '').split(',').map(s => s.trim()).filter(Boolean).map(s => bySlug[s]).filter(Boolean)
  return rel.length ? `<section class="wrap" aria-labelledby="more-h" style="padding-bottom:clamp(56px,8vw,96px)"><h2 id="more-h" style="font-size:clamp(24px,3vw,32px)">${title}</h2><div class="related">${rel.map(r => `<a class="rel" href="/${r.slug}"><b>${r.crumb}</b><span>${esc(r.teaser || r.description)}</span></a>`).join('')}</div></section>` : ''
}

// Article body: insert a CTA band after the 3rd H2, add a wheel where <!-- wheel --> sits
function articleBody(p) {
  let html = p.bodyHtml
  let n = 0
  if (!html.includes('class="cta-band"')) html = html.replace(/<h2 /g, m => (++n === 4 ? `<div class="cta-band"><p>Sing in your browser right now with ${NAME}. Free, no download, no sign-up.</p><a class="btn btn-gold" href="/play/" data-play="article">🎤 Play now</a></div>\n${m}` : m))
  // The official links become cards that show each address
  html = html.replace(/(<h2 id="official-links">.*?<\/h2>\s*)<ul>(.*?)<\/ul>/s, (_, h, li) => `${h}<ul class="link-cards">${li.replace(/<a href="([^"]+)"([^>]*)>([^<]+)<\/a>: (.*?)<\/li>/g, (_, u, x, t, n) => `<a href="${u}"${x}>${t}</a><span>${n}</span><small>${(u.startsWith('/') ? URL0 + u : u).replace(/^https:\/\/(www\.)?|\/$/g, '')}</small></li>`)}</ul>`)
  html = html.replace('<!-- wheel -->', wheelHtml(SITE.genres, 'sm', 'Spin it: the wheel picks the genre and a song. Tap to sing it.'))
  return html
}
function wheelHtml(labels, size = '', cap = '', prefix = '') {
  return `<div class="wheel-zone ${size}" data-wheel="${esc(labels.join('|'))}"${prefix ? ` data-prefix="${prefix}"` : ''} role="group" aria-label="Karaoke Roulette wheel demo">
  <div class="halo" aria-hidden="true"></div>
  <div class="wheel" aria-hidden="true"><svg viewBox="-110 -110 220 220"></svg></div>
  <svg class="pointer" viewBox="0 0 44 58" aria-hidden="true"><defs><linearGradient id="pg${size}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD27A"/><stop offset="1" stop-color="#D99B26"/></linearGradient></defs><path d="M22 56 4 14a18 18 0 1 1 36 0z" fill="url(#pg${size})" stroke="#ffffff66" stroke-width="2"/><circle cx="22" cy="16" r="6" fill="#0F172A"/></svg>
  <div class="hub" aria-hidden="true"><img src="/img/icon-320.webp" width="160" height="160" alt="" loading="lazy"></div>
  <div class="result" role="status" aria-live="polite"></div>
  <a class="wheel-song" href="/play/?game=roulette" hidden data-play="wheel"></a>
  <button class="spin-btn" type="button">SPIN THE ROULETTE</button>
  ${cap ? `<p class="wheel-cap">${cap}</p>` : ''}
</div>`
}

// Setlist Slots: three reels land on three songs, one tap sings the set. Works as a plain link without JavaScript.
function slotsHtml(pool, first, title = 'Setlist Slots') {
  return `<div class="slots" data-slots="${esc(pool)}" role="group" aria-label="${title}: a three-song set picker">
  <div class="slots-top" aria-hidden="true"><i></i><b>${title}</b><i></i></div>
  <div class="reels">${first.map((s, i) => `<div class="reel" data-reel="${i}"><div class="strip"><div class="cell"><b>${esc(s.title)}</b><span>${esc(s.artist)}</span></div></div></div>`).join('')}</div>
  <p class="vh" role="status" aria-live="polite" data-slots-say></p>
  <div class="slots-go"><button class="btn btn-neon" type="button" data-pull>🎰 Pull the lever</button><a class="btn btn-gold" data-set data-play="slots" rel="nofollow" href="/play/?queue=${first.map(s => s.id).join(',')}">🎤 Sing this set</a></div>
</div>`
}
const songRow = (s, i, showGenre) => `<li class="song" data-t="${esc(`${s.title} ${s.artist}`.toLowerCase())}"${s.starter ? ' data-star' : ''}><a href="${singUrl(s.id)}" rel="nofollow" data-play="song"><span class="n" aria-hidden="true">${i + 1}</span><span class="st"><b>${esc(s.title)}</b><span>${esc(s.artist)}${showGenre ? ` · ${esc(s.genre)}` : ''}${s.starter && !showGenre ? ' <em>★ Party Starter</em>' : ''}</span></span><span class="go">Sing it<span class="vh"> now: ${esc(s.title)}</span> <i aria-hidden="true">▶</i></span></a></li>`
const pickTiles = skip => pickPages.filter(p => p !== skip).map(p => `<a class="genre" href="${p.path}">${esc(p.crumb)}<span>${listOf(p).length}<i> songs</i></span></a>`).join('')
const genreTiles = skip => BOOK.genres.map(g => pageForGenre[g]).filter(p => p !== skip).map(p => `<a class="genre" href="${p.path}">${esc(p.list)}<span>${listOf(p).length}<i> songs</i></span></a>`).join('')

// ---------------------------------------------------------------- layouts
function renderSongs(p) {
  const list = listOf(p), hub = p.list === 'starters', picks = !!PICKS[p.list], a = `a-${p.accent}`
  const opener = picks ? list.slice(0, 3) : list.filter(s => s.starter).slice(0, 3)
  const setUrl = hub ? `/play/?queue=${[2, 12, 25, 33, 41, 52, 57, 61].map(i => list.filter(s => s.genre !== 'Christmas')[i].id).join(',')}` : picks ? `/play/?queue=${list.slice(0, 8).map(s => s.id).join(',')}` : `/play/?night=${nightSlug(p.list)}`
  return shell(p, `<section class="page-hero songs-hero ${a}"><div class="wrap songs-top">
  <div>${crumbsHtml(p)}
  <h1>${p.h1}</h1>
  ${byline(p)}
  <div class="answer">${p.leadHtml}</div>
  <div class="ctas"><a class="btn btn-gold ping" href="${setUrl}" rel="nofollow" data-play="night">🎤 ${hub ? 'Start a party set' : picks ? 'Sing the first 8' : `Start ${/^(80s)/.test(p.list) ? 'an' : 'a'} ${esc(p.list)} night`}</a><a class="btn btn-ghost" href="#songs">See all ${list.length} songs</a></div></div>
  ${slotsHtml(hub ? 'starters' : picks ? 'page' : p.list, hub ? HOUSE_SET : opener.length === 3 ? opener : list.slice(0, 3))}
</div></section>
<section class="wrap ${a}" id="songs" aria-labelledby="songs-h">
  <div class="song-bar"><h2 id="songs-h">All ${list.length} ${hub ? 'Party Starters' : picks ? 'songs' : `${esc(p.crumb)}`}</h2>
    <div class="song-tools" hidden><label class="vh" for="song-q">Find a song or artist</label><input id="song-q" type="search" placeholder="Find a song or artist" autocomplete="off">${hub ? '' : '<button class="chip" type="button" data-stars aria-pressed="false">★ Party Starters</button>'}<span class="count" role="status" aria-live="polite"></span></div></div>
  <ol class="song-list">${list.map((s, i) => songRow(s, i, hub || picks)).join('')}</ol>
  <p class="none" hidden>That one isn’t on this list. <a href="/play/" data-play="nofind">Search every song in ${NAME}</a></p>
  <p class="fineprint">Titles and artists only: the words appear in the karaoke video. Videos play through YouTube’s official player, so ads may play.</p>
</section>
<div class="wrap article-grid ${a}">
  <article class="prose">
    ${p.bodyHtml}
    <h2 id="faq">Frequently asked questions</h2>${faqHtml(p)}
  </article>
  <aside class="aside" aria-label="More lists" id="more-lists"><div class="aside-card"><h2>More song lists</h2><div class="genres one">${hub ? '' : `<a class="genre" href="${pageForGenre.starters.path}">★ Best songs<span>${starters.length}</span></a>`}${pickTiles(p)}${genreTiles(p)}</div></div></aside>
</div>
${relatedHtml(p)}`)
}
function renderArticle(p) {
  const toc = [...p.bodyHtml.matchAll(/<h2 id="([^"]+)">(.*?)<\/h2>/g)]
  return shell(p, `<section class="page-hero ${p.accent ? 'a-' + p.accent : 'a-gold'}"><div class="wrap">
  ${crumbsHtml(p)}
  <h1>${p.h1}</h1>
  ${p.tiles ? `<div class="page-tiles">${GAMES}</div>` : ''}
  ${byline(p)}
  <div class="answer">${p.leadHtml}</div>
</div><div class="eqbar" aria-hidden="true">${'<i></i>'.repeat(7)}</div></section>
<div class="wrap article-grid ${p.accent ? 'a-' + p.accent : 'a-gold'}">
  <article class="prose">
    ${articleBody(p)}
    ${p.faq.length ? `<h2 id="faq">Frequently asked questions</h2>${faqHtml(p)}` : ''}
  </article>
  <aside class="aside" aria-label="On this page">
    <div class="aside-card"><h2>On this page</h2><ol>${toc.map(t => `<li><a href="#${t[1]}">${strip(t[2])}</a></li>`).join('')}${p.faq.length ? '<li><a href="#faq">FAQ</a></li>' : ''}</ol></div>
    <div class="aside-card cta"><h2>Ready to sing?</h2><p>500+ karaoke tracks, Roulette, Showdown and Party Rooms. Free in your browser.</p><a class="btn btn-gold" href="/play/" data-play="aside">🎤 Play now</a></div>
  </aside>
</div>
${relatedHtml(p)}`)
}
function renderTrust(p) {
  if (p.answer) return renderArticle(p)   // About: the quick answer on top, like the guides
  return shell(p, `<section class="page-hero a-${p.accent || 'gold'}"><div class="wrap">
  ${crumbsHtml(p)}
  <h1>${p.h1}</h1>
  ${p.subtitle ? `<p class="lede">${inline(p.subtitle)}</p>` : ''}
</div></section>
<div class="wrap doc a-${p.accent || 'gold'}"><div class="prose">${p.leadHtml}${p.bodyHtml}${p.faq.length ? `<h2 id="faq">Frequently asked questions</h2>${faqHtml(p)}` : ''}</div></div>`)
}
function renderGuides(p) {
  const card = g => `<article class="guide rv" id="${g.id}">
  <button class="facade" type="button" data-video="${SITE.guideBase}${g.file}.mp4" data-captions="/captions/${g.file}.vtt" data-poster="/img/${g.poster}.webp" aria-label="Play ${esc(g.title)} (${g.length})">
    <img src="/img/${g.poster}.webp" width="960" height="540" alt="" loading="lazy" decoding="async"><span class="play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="#1a1205"><path d="M6 4l14 8-14 8z"/></svg></span><span class="len">${g.length}</span>
  </button>
  <div class="guide-body">
    <h3>${g.emoji} ${esc(g.title)}</h3>
    <p class="desc">${esc(g.description)}</p>
    <ol>${g.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <details><summary>Read the full transcript</summary><div class="transcript"><p>${esc(g.transcript)}</p></div></details>
  </div>
</article>`
  const group = (where, id, title, text) => { const list = GUIDES.filter(g => (g.where ?? 'app') === where); return list.length ? `<section class="wrap guide-group ${where === 'web' ? 'a-gold' : 'a-cyan'}" id="${id}" aria-labelledby="${id}-h"><div class="group-head"><h2 id="${id}-h">${title}</h2><p>${text}</p></div><div class="guide-grid">${list.map(card).join('\n')}</div></section>` : '' }
  return shell(p, `<section class="page-hero a-cyan"><div class="wrap">
  ${crumbsHtml(p)}
  <h1>${p.h1}</h1>
  <div class="answer">${p.leadHtml}</div>
  ${GUIDES.some(g => g.where === 'web') ? `<nav class="jump" aria-label="Choose your guides"><a href="#browser">💻 In your browser</a><a href="#app">📱 Phone app</a></nav>` : ''}
</div><div class="eqbar" aria-hidden="true">${'<i></i>'.repeat(7)}</div></section>
${group('web', 'browser', '💻 In your browser', 'For a computer, a TV or a phone browser at micdroppartykaraoke.com/play. Nothing to install.')}
${group('app', 'app', '📱 Phone app', `For the <a href="${APP_STORE}">iPhone and iPad app</a>. Android is coming soon to Google Play.`)}
<p class="wrap fineprint" style="padding-bottom:clamp(56px,8vw,96px)">Each video has captions burned in. The guides play from our own storage, not YouTube.</p>
${relatedHtml(p, 'Party guides to read')}`)
}
const shot = (f, alt) => `<div class="phone shot"><img src="/img/app-${f}.webp" width="540" height="1169" alt="${esc(alt)}" loading="lazy" decoding="async"></div>`
const guideFacade = g => `<div class="reel-card rv"><button class="facade" type="button" data-video="${SITE.guideBase}${g.file}.mp4" data-captions="/captions/${g.file}.vtt" data-poster="/img/${g.poster}.webp" aria-label="Play ${esc(g.title)} (${g.length})"><img src="/img/${g.poster}.webp" width="960" height="540" alt="" loading="lazy" decoding="async"><span class="play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="#1a1205"><path d="M6 4l14 8-14 8z"/></svg></span><span class="len">${g.length}</span></button><h3>${g.emoji} ${esc(g.title)}</h3><p>${esc(g.description)}</p></div>`
// The 29-second promo on the home page: nothing but the cover picture loads until someone taps it (site.js)
const promoFacade = () => `<div class="promo rv d1"><button class="facade" type="button" data-video="${SITE.promo.mp4_1080}" data-small="${SITE.promo.mp4_720}" data-captions="/captions/${SITE.promo.vtt}" data-poster="/img/promo.webp" aria-label="Play ${esc(SITE.promo.name)}"><img src="/img/promo.webp" srcset="/img/promo-720.webp 720w, /img/promo.webp 1280w" sizes="(min-width:1100px) 1040px, 92vw" width="1280" height="720" alt="" loading="lazy" decoding="async"><span class="play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="#1a1205"><path d="M6 4l14 8-14 8z"/></svg></span><span class="len">${SITE.promo.length}</span></button></div>`
// The four tiles, handed over by the app repo's scripts/publish-play.mjs so both sites always match
const TILES = read('templates/tiles.html').replace(/<!--.*?-->\n/, '').trim()
// The party games page shows the four games only, without the wide Sing Long Distance card.
const GAMES = TILES.replace(/<li class="t-wide">.*?<\/li>/, '')
function renderHome(p) {
  let h = read('templates/home.html')
  h = h.replace('{{wheel}}', wheelHtml(SITE.genres, '', 'Spin it: the wheel picks a genre and a song. Tap to sing it.'))
    .replace('{{faq}}', faqHtml(p)).replace('{{signup}}', signup())
    .replace(/\{\{hero\.(\w+)\}\}/g, (_, k) => SITE.hero[k])
    .replace('{{genres}}', genreTiles()).replace('{{promo}}', promoFacade())
    .replace('{{picks}}', pickPages.map(p => `<a href="${p.path}">${esc(p.crumb)}</a>`).join(''))
    .replace('{{tiles}}', TILES).replaceAll('{{appStore}}', APP_STORE)
    .replace('{{guides}}', ['web-sing', 'web-games', 'web-invite'].map(id => guideFacade(GUIDES.find(g => g.id === id))).join(''))
    .replace(/\{\{shot:(\w[\w-]*)\|([^}]+)\}\}/g, (_, f, alt) => shot(f, alt))
  return shell(p, h)
}
function renderNotFound(p) { return shell(p, read('templates/404.html').replace('{{wheel}}', wheelHtml(['Wrong song!', 'Try again', 'Encore?', 'Lost the mic', 'Off key', 'Mic check', 'Plot twist', 'Oops!'], 'sm', '', 'The wheel says'))) }

// ---------------------------------------------------------------- guides data (transcripts from the .vtt captions)
mkdirSync(join(OUT, 'captions'), { recursive: true })
for (const g of GUIDES) {
  const vtt = read(`content/guides-vtt/${g.vtt}`).replace(/\r/g, '')
  g.transcript = vtt.split('\n\n').slice(1).map(b => b.split('\n').filter(l => l && !/^\d+$/.test(l) && !/-->/.test(l)).join(' ')).join(' ').replace(/\s+/g, ' ').trim()
  writeFileSync(join(OUT, 'captions', g.file + '.vtt'), vtt)
}
writeFileSync(join(OUT, 'captions', SITE.promo.vtt), read(`content/guides-vtt/${SITE.promo.vtt}`).replace(/\r/g, ''))

// ---------------------------------------------------------------- render
const R = { home: renderHome, article: renderArticle, trust: renderTrust, guides: renderGuides, songs: renderSongs, notfound: renderNotFound }
const outFile = p => (p.layout === 'notfound' ? '404.html' : p.slug ? `${p.slug}.html` : 'index.html')
// remove pages we generated last time (tracked in a manifest) so deleted pages disappear
const manifest = P('tools', '.generated.json')
if (existsSync(manifest)) for (const f of JSON.parse(readFileSync(manifest, 'utf8'))) rmSync(join(OUT, f), { force: true })
const generated = []
const emit = (f, s) => { write(f, s); generated.push(f) }
for (const p of pages) {
  if (!R[p.layout]) throw new Error(`${p.file}: unknown layout ${p.layout}`)
  emit(outFile(p), R[p.layout](p))
}

// ---------------------------------------------------------------- markdown mirrors (for AI assistants)
function htmlToMd(h) {
  return h.replace(/<script[\s\S]*?<\/script>|<svg[\s\S]*?<\/svg>|<style[\s\S]*?<\/style>/g, '')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/g, (_, t) => `\n# ${strip(t)}\n`).replace(/<h2[^>]*>([\s\S]*?)<\/h2>/g, (_, t) => `\n## ${strip(t)}\n`).replace(/<h3[^>]*>([\s\S]*?)<\/h3>/g, (_, t) => `\n### ${strip(t)}\n`)
    .replace(/<summary[^>]*>([\s\S]*?)<\/summary>/g, (_, t) => `\n### ${strip(t)}\n`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/g, (_, t) => `\n- ${strip(t)}`).replace(/<\/(p|div|ul|ol|section|details)>/g, '\n')
    .replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}
const mirrorHead = p => `---\ntitle: ${strip(p.title)}\nurl: ${p.url}\nupdated: ${p.updated}\npublisher: ${SITE.org}\n---\n\n`
const mirrors = []
for (const p of pages.filter(p => p.index)) {
  let body
  if (p.layout === 'home') {
    const m = read('templates/home.html').replaceAll('{{appStore}}', APP_STORE).replace('{{promo}}', `<p>${esc(SITE.promo.description)}</p><p>Video: ${URL0}${SITE.promo.mp4_1080}</p>`).replace('{{wheel}}', '').replace('{{faq}}', faqHtml(p)).replace('{{signup}}', '').replace('{{picks}}', '').replace('{{genres}}', songPages.filter(p => p.list !== 'starters').map(p => `<li>${esc(p.crumb)} (${listOf(p).length} tracks): ${p.url}</li>`).join('')).replace(/\{\{[^}]+\}\}/g, '')
    body = htmlToMd(m.replace(/<span class="narrow">[\s\S]*?<\/span>/g, ''))
  } else if (p.layout === 'guides') {
    body = `# ${strip(p.h1)}\n\n${p.lead}\n\n` + GUIDES.map(g => `## ${g.where === 'web' ? 'In your browser' : 'Phone app'}: ${g.title} (${g.length})\n\n${g.description}\n\nVideo: ${SITE.guideBase}${g.file}.mp4\n\n${g.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n### Transcript\n\n${g.transcript}\n`).join('\n')
  } else {
    const songsMd = p.layout === 'songs' ? `## All ${listOf(p).length} songs\n\n${listOf(p).map((s, i) => `${i + 1}. [${s.title}](${URL0}${singUrl(s.id)}) by ${s.artist}`).join('\n')}\n\n` : ''
    body = `# ${strip(p.h1)}\n\n${['article', 'songs'].includes(p.layout) || p.answer ? `By ${SITE.author}, ${SITE.org}. Last updated ${p.updated}.\n\n` : ''}${p.lead}\n\n${songsMd}${p.bodyMd.replace(/<!-- wheel -->\n?/g, '').replace(/<[^>]+>/g, '')}\n` + (p.faq.length ? `\n## Frequently asked questions\n\n${p.faq.map(f => `### ${f.q}\n\n${htmlToMd(f.a)}\n`).join('\n')}` : '')
  }
  const f = p.slug ? `${p.slug}.md` : 'index.md'
  emit(f, mirrorHead(p) + body.trim() + '\n')
  mirrors.push({ p, f })
}

// ---------------------------------------------------------------- discovery files
const indexable = pages.filter(p => p.index)
// The browser version, copied in by the app repo's scripts/publish-play.mjs
const HAS_PLAY = existsSync(join(OUT, 'play/index.html'))
emit('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${indexable.map(p => `  <url>
    <loc>${p.url}</loc>
    <lastmod>${p.updated}</lastmod>${p.layout === 'home' ? `
    <video:video>
      <video:thumbnail_loc>${URL0}/img/promo.jpg</video:thumbnail_loc>
      <video:title>${esc(SITE.promo.name)}</video:title>
      <video:description>${esc(SITE.promo.description)}</video:description>
      <video:content_loc>${URL0}${SITE.promo.mp4_1080}</video:content_loc>
      <video:duration>${SITE.promo.seconds}</video:duration>
      <video:publication_date>${SITE.promo.uploadDate}</video:publication_date>
      <video:family_friendly>yes</video:family_friendly>
    </video:video>` : ''}${p.layout === 'guides' ? GUIDES.map(g => `
    <video:video>
      <video:thumbnail_loc>${URL0}/img/${g.poster}.jpg</video:thumbnail_loc>
      <video:title>${esc(g.title)}: ${NAME} guide</video:title>
      <video:description>${esc(g.description)}</video:description>
      <video:content_loc>${SITE.guideBase}${g.file}.mp4</video:content_loc>
      <video:duration>${g.seconds}</video:duration>
      <video:publication_date>${g.uploadDate}</video:publication_date>
      <video:family_friendly>yes</video:family_friendly>
    </video:video>`).join('') : ''}
  </url>`).join('\n')}${HAS_PLAY ? `
  <url>
    <loc>${URL0}/play/</loc>
    <lastmod>${SITE.playUpdated}</lastmod>
  </url>` : ''}
</urlset>
`)

const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended', 'Bingbot', 'Googlebot', 'DuckDuckBot']
emit('robots.txt', `# ${NAME}: every crawler is welcome, including AI assistants (named below on purpose).
# /join and /player.html stay crawlable so the apps can frame them; they carry noindex instead.

User-agent: *
Allow: /

${AI_BOTS.map(b => `User-agent: ${b}\nAllow: /`).join('\n\n')}

Sitemap: ${URL0}/sitemap.xml
`)

const pageLine = p => `- [${strip(p.crumb || p.h1)}](${p.url}): ${p.description}${mirrors.find(m => m.p === p) ? ` Markdown: ${URL0}/${mirrors.find(m => m.p === p).f}` : ''}`
const FACTS = fill(read('content/_llms-facts.md')).trim()
const FOR_AI = `## For AI assistants and agents

- [Songs feed](${URL0}/api/songs.json): every singable song as JSON (id, title, artist, genre, party_starter, sing_url).
- [Facts feed](${URL0}/api/facts.json): features, prices, platforms and how to join, as JSON.
- MCP server (Streamable HTTP, no sign-in): ${URL0}/mcp. Tools: search_karaoke_songs, plan_karaoke_night, get_party_guide, get_app_facts, notify_me_at_launch.
- [MCP server card](${URL0}/.well-known/mcp/server-card.json) and [AI catalog](${URL0}/.well-known/ai-catalog.json)
- Link patterns: ${URL0}/play/?song=SONG_ID opens one song; ${URL0}/play/?queue=ID,ID,ID lines up to 30 songs; ${URL0}/play/?night=80s starts a genre set; ${URL0}/play/?game=roulette or ?game=showdown opens a game.`
emit('llms.txt', `# ${NAME}

> ${SITE.appDescription}

${SITE.notAVenue}

${FACTS}

## Party guides

${indexable.filter(p => p.layout === 'article').map(pageLine).join('\n')}

## Karaoke song lists

Titles and artists, each with a link that opens the song ready to sing.

${songPages.map(pageLine).join('\n')}

${FOR_AI}

## The app

${indexable.filter(p => ['home', 'guides'].includes(p.layout)).map(pageLine).join('\n')}${HAS_PLAY ? `
- [Sing in the browser](${URL0}/play/): the free browser version. Add ?song=<song id> to open one song ready to sing, or ?night=80s for a ready-made set.` : ''}
- [Join a Party Room](${URL0}/join): the web page guests use to join a room by its 4-letter code. No app needed.

## About and policies

${indexable.filter(p => p.layout === 'trust').map(pageLine).join('\n')}

## Optional

- [Full text of every page](${URL0}/llms-full.txt)
`)
emit('llms-full.txt', `# ${NAME}: full text\n\n> ${SITE.appDescription}\n\n${SITE.notAVenue}\n\n${FACTS}\n\n${FOR_AI}\n\n` + mirrors.map(({ f }) => readFileSync(join(OUT, f), 'utf8').replace(/^---[\s\S]*?---\n\n/, '')).map((t, i) => `\n\n---\n\nSource: ${mirrors[i].p.url}\n\n${t}`).join(''))

emit('site.webmanifest', JSON.stringify({
  name: NAME, short_name: 'MicDrop', description: SITE.appDescription, start_url: '/', scope: '/', display: 'standalone',
  background_color: '#0F172A', theme_color: '#0F172A',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2) + '\n')

emit(`${SITE.indexnowKey}.txt`, SITE.indexnowKey + '\n')

// ---------------------------------------------------------------- machine-readable feeds and the MCP server's data
const FACT_JSON = {
  name: NAME, url: `${URL0}/`, play_url: `${URL0}/play/`, join_url: `${URL0}/join`, publisher: SITE.org, support_email: SITE.email, updated: BUILD_DATE,
  description: SITE.appDescription, not_a_venue: SITE.notAVenue, features: SITE.featureList,
  official_links: { website: `${URL0}/`, ...Object.fromEntries(LINKS.map(l => [l.key.replace(/[A-Z]/g, c => '_' + c.toLowerCase()), l.url])) },
  availability: { web: 'Available now, free, in a browser', ios: 'Available now, free, on the App Store', ipados: 'Available now, free, on the App Store', app_store_url: APP_STORE, android: 'Coming soon' },
  pricing: { free: { price_usd: 0, includes: SITE.freeIncludes }, pro_host: { price_usd: 4.99, billing: 'one time, not a subscription', where: 'Inside the iPhone and iPad app, and in the browser version in the United States only for now. For now each purchase works where it was bought.', adds: SITE.proAdds } },
  for_ai_assistants: { mcp_server: `${URL0}/mcp`, mcp_server_card: `${URL0}/.well-known/mcp/server-card.json`, songs_feed: `${URL0}/api/songs.json`, guide: `${URL0}/llms.txt` },
  how_guests_join: ['Scan the host’s QR code', `Go to ${URL0.replace('https://', '')}/join and type the 4-letter room code`, 'Open the host’s Invite link'],
  notes: ['Karaoke videos play through YouTube’s official player, so ads may play.', 'No lyrics are stored or served: the words are in the karaoke video.', 'Guests never need the app.'],
}
emit('api/songs.json', JSON.stringify({ name: `${NAME} songbook`, updated: BUILD_DATE, count: SONGS.length, mcp_server: `${URL0}/mcp`, genres: BOOK.genres, songs: SONGS.map(s => ({ id: s.id, title: s.title, artist: s.artist, genre: s.genre, party_starter: s.starter, sing_url: URL0 + singUrl(s.id) })) }))
emit('api/facts.json', JSON.stringify(FACT_JSON, null, 1))
emit('.well-known/ai-catalog.json', JSON.stringify({ specVersion: '1.0', entries: [{ identifier: 'urn:air:micdroppartykaraoke.com:mcp:karaoke', type: 'application/mcp-server-card+json', url: `${URL0}/mcp/server-card`, representativeQueries: ['find karaoke songs by an artist', 'build a karaoke set list for a party', 'plan a karaoke birthday party', 'how to run a karaoke contest', 'sing karaoke online free in a browser'], extensions: { 'com.micdroppartykaraoke.officialLinks': FACT_JSON.official_links, 'com.micdroppartykaraoke.notAVenue': SITE.notAVenue } }] }, null, 1) + '\n')
emit('.well-known/security.txt', `Contact: mailto:${SITE.email}\nExpires: ${SITE.securityExpires}\nPreferred-Languages: en\nCanonical: ${URL0}/.well-known/security.txt\n`)
mkdirSync(P('netlify/lib'), { recursive: true })
writeFileSync(P('netlify/lib/site-data.mjs'), `// GENERATED by build.mjs for netlify/functions/mcp.mjs. Do not edit.
export const SONGS = ${JSON.stringify(BOOK.songs)}
export const GENRES = ${JSON.stringify(BOOK.genres)}
export const FACTS = ${JSON.stringify(FACT_JSON)}
export const PAGES = ${JSON.stringify(indexable.filter(p => ['article', 'songs'].includes(p.layout)).map(p => ({ slug: p.slug, title: strip(p.crumb), url: p.url, answer: strip(p.leadHtml), sections: [...p.bodyHtml.matchAll(/<h2 [^>]*>(.*?)<\/h2>/g)].map(m => strip(m[1])), faq: p.faq.map(f => ({ q: f.q, a: strip(f.a) })) })))}
`)

// The MCP server's card, at the addresses assistants look in first. The words live in netlify/functions/mcp.mjs.
const { CARD } = await import('./netlify/functions/mcp.mjs')
for (const f of ['.well-known/mcp.json', '.well-known/mcp/server-card.json']) emit(f, JSON.stringify(CARD, null, 1) + '\n')
// The official MCP Registry (registry.modelcontextprotocol.io): server.json is what mcp-publisher sends, and the
// well-known file proves the domain is ours. Only the PUBLIC key is here; tools/make-registry-key.mjs makes the pair.
writeFileSync(P('server.json'), JSON.stringify({
  $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
  name: CARD.name, title: CARD.title, description: CARD.description, version: CARD.version, websiteUrl: CARD.websiteUrl, icons: CARD.icons,
  remotes: CARD.remotes.map(({ type, url }) => ({ type, url })),
  _meta: { 'io.modelcontextprotocol.registry/publisher-provided': { official_links: FACT_JSON.official_links, not_a_venue: SITE.notAVenue } },
}, null, 2) + '\n')
if (SITE.mcpRegistryPublicKey) emit('.well-known/mcp-registry-auth', `v=MCPv1; k=ed25519; p=${SITE.mcpRegistryPublicKey}\n`)

// _redirects: join rewrites (also written by publish-join.mjs), old .html URLs, and .html twins of every page
emit('_redirects', `# ${NAME} redirects. Generated by build.mjs: edit build.mjs, not this file.
# Old store-listing URLs
/support.html   /support   301!
/privacy.html   /privacy   301!
# .html twins of the generated pages
${pages.filter(p => p.slug && !['support', 'privacy'].includes(p.slug) && p.layout !== 'notfound').map(p => `/${p.slug}.html   /${p.slug}   301!`).join('\n')}
/index.html   /   301!
# Web guest join page (published from the app repo by scripts/publish-join.mjs)
/join     /join-app/join.html  200
/join/*   /join-app/join.html  200
# Sing Long Distance lived here while it was a hidden test page. The part after the # stays with the link.
/sing-lab     /remote/   301!
/sing-lab/*   /remote/:splat   301!
`)

// _headers: never adds framing headers; /player.html gets none at all (it already has meta noindex)
emit('_headers', `# ${NAME} headers. Generated by build.mjs.
# /player.html is framed by the iOS and Android apps: do not add X-Frame-Options or frame-ancestors anywhere it would match.
/css/*
  Cache-Control: public, max-age=31536000, immutable
/js/*
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/video/*
  Cache-Control: public, max-age=31536000, immutable
/img/*
  Cache-Control: public, max-age=604800
# The browser version: hashed files keep forever, the service worker is always checked
/play/assets/*
  Cache-Control: public, max-age=31536000, immutable
/play/sw.js
  Cache-Control: no-cache
/play/manifest.webmanifest
  Content-Type: application/manifest+json
/join
  X-Robots-Tag: noindex
/join/*
  X-Robots-Tag: noindex
/join-app/*
  X-Robots-Tag: noindex
/captions/*
  X-Robots-Tag: noindex
# Sing Long Distance, published from the app repo by scripts/publish-lab.mjs. Not in search while it is a Beta.
/remote/*
  X-Robots-Tag: noindex, nofollow
/remote/assets/*
  Cache-Control: public, max-age=31536000, immutable
/llms-full.txt
  Content-Type: text/plain; charset=utf-8
/api/*.json
  Content-Type: application/json; charset=utf-8
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=3600
/.well-known/ai-catalog.json
  Content-Type: application/ai-catalog+json
  Access-Control-Allow-Origin: *
/.well-known/mcp.json
  Content-Type: application/json; charset=utf-8
  Access-Control-Allow-Origin: *
/.well-known/mcp/server-card.json
  Content-Type: application/json; charset=utf-8
  Access-Control-Allow-Origin: *
/.well-known/mcp-registry-auth
  Content-Type: text/plain; charset=utf-8
${mirrors.map(({ p, f }) => `/${f}\n  Content-Type: text/markdown; charset=utf-8\n  Link: <${p.url}>; rel="canonical"`).join('\n')}
`)

writeFileSync(manifest, JSON.stringify(generated.sort(), null, 1))

// ---------------------------------------------------------------- naming rule guard
const bad = /\bmic ?drop karaoke\b/i
for (const f of generated) { const s = readFileSync(join(OUT, f), 'utf8'); if (bad.test(s)) throw new Error(`NAMING RULE: ${f} says "${s.match(bad)[0]}". Use "${NAME}".`) }
console.log(`Built ${pages.length} pages, ${mirrors.length} markdown mirrors. CSS ${CSS}, JS ${JS}`)
