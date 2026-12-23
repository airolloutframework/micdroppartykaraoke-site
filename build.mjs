// MicDrop Party Karaoke site builder. No dependencies: `node build.mjs`.
// Reads content/*.md (page words), content/site.json, content/guides.json and templates/*.html,
// and writes the finished site into public/. player.html, join-app/ and play/ in public/ are never touched.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, rmSync, copyFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const ROOT = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const P = (...a) => join(ROOT, ...a)
const read = f => readFileSync(P(f), 'utf8')
const SITE = JSON.parse(read('content/site.json'))
const GUIDES = JSON.parse(read('content/guides.json'))
const URL0 = SITE.url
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
  const raw = read(`content/${file}`).replace(/\r/g, '')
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

// ---------------------------------------------------------------- assets (hashed css/js)
for (const d of ['css', 'js']) rmSync(join(OUT, d), { recursive: true, force: true })
const css = read('src/css/site.css'), js = read('src/js/site.js'), ajs = read('src/js/analytics.js')
const CSS = `/css/site.${hash(css)}.css`, JS = `/js/site.${hash(js)}.js`, AJS = `/js/analytics.${hash(ajs)}.js`
write(CSS, css); write(JS, js); write(AJS, ajs)

// ---------------------------------------------------------------- schema
const ORG = {
  '@type': 'Organization', '@id': `${URL0}/#org`, name: SITE.org, url: `${URL0}/`,
  logo: { '@type': 'ImageObject', url: `${URL0}/img/logo-512.png`, width: 512, height: 512 },
  email: SITE.email, contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: SITE.email, availableLanguage: 'English' },
  brand: { '@id': `${URL0}/#brand` }, sameAs: [],
}
const BRAND = { '@type': 'Brand', '@id': `${URL0}/#brand`, name: NAME, logo: `${URL0}/img/logo-512.png`, slogan: 'The karaoke party app that turns any room into a stage' }
const WEBSITE = { '@type': 'WebSite', '@id': `${URL0}/#website`, name: NAME, alternateName: 'MicDrop', url: `${URL0}/`, inLanguage: 'en-US', publisher: { '@id': `${URL0}/#org` } }
const APP = {
  '@type': 'SoftwareApplication', '@id': `${URL0}/#app`, name: NAME, url: `${URL0}/`,
  applicationCategory: 'EntertainmentApplication', applicationSubCategory: 'Karaoke', operatingSystem: 'iOS, iPadOS, Android, Web',
  description: SITE.appDescription, image: `${URL0}/og-image.png`,
  author: { '@id': `${URL0}/#org` }, publisher: { '@id': `${URL0}/#org` },
  featureList: SITE.featureList,
  offers: [
    { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'USD', description: 'The free version: full songbook and queue, Roulette, Showdown, Party Rooms for up to 4 guests.' },
    { '@type': 'Offer', name: 'Pro Host', price: '4.99', priceCurrency: 'USD', description: 'Pro Host: a one-time in-app purchase that unlocks every host feature. Not a subscription.' },
  ],
}
const PERSON = { '@type': 'Person', '@id': `${URL0}/about#steve`, name: SITE.author, url: `${URL0}/about`, worksFor: { '@id': `${URL0}/#org` } }
const crumbsLd = p => ({
  '@type': 'BreadcrumbList', '@id': `${p.url}#breadcrumb`,
  itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${URL0}/` }, ...(p.slug ? [{ '@type': 'ListItem', position: 2, name: p.crumb, item: p.url }] : [])],
})
const faqLd = p => p.faq.length ? { '@type': 'FAQPage', '@id': `${p.url}#faq`, mainEntity: p.faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: strip(f.a) } })) } : null
function howtoLd(p) {
  if (!p.howto) return null
  const re = new RegExp(`\\n## ${p.howto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^\\n]*\\n([\\s\\S]*?)(?=\\n## |$)`)
  const sec = ('\n' + p.bodyMd).match(re)
  if (!sec) throw new Error(`${p.file}: howto section "${p.howto}" not found`)
  const steps = [...sec[1].matchAll(/^\d+\. \*\*(.+?)\*\*\s*(.*)$/gm)].map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s[1].replace(/[.:]$/, ''), text: strip(inline(s[2])), url: `${p.url}#${slugify(p.howto)}` }))
  if (steps.length < 2) throw new Error(`${p.file}: howto needs numbered "**Step.** text" items`)
  return { '@type': 'HowTo', '@id': `${p.url}#howto`, name: strip(p.howtoName || p.howto), description: strip(p.description), totalTime: p.howtoTime || undefined, step: steps, image: `${URL0}/og-image.png` }
}
const HERO_VIDEO = {
  '@type': 'VideoObject', '@id': `${URL0}/#hero-video`, name: `${NAME}: party night loop`,
  description: 'A short, silent loop of friends singing karaoke at home in front of a TV. AI-generated footage used as the website background.',
  thumbnailUrl: [SITE.hero.poster], uploadDate: SITE.hero.uploadDate, duration: 'PT10S', contentUrl: SITE.hero.mp4_1080, publisher: { '@id': `${URL0}/#org` },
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
  if (p.layout === 'home') { nodes.push(APP, HERO_VIDEO); page.about = { '@id': `${URL0}/#app` }; page.primaryImageOfPage = `${URL0}/og-image.png`; page.video = { '@id': `${URL0}/#hero-video` } }
  nodes.push(page); if (p.layout !== 'notfound') nodes.push(crumbsLd(p)); else delete page.breadcrumb
  if (p.layout === 'article') {
    nodes.push(PERSON, {
      '@type': 'Article', '@id': `${p.url}#article`, headline: strip(p.h1), description: p.description, image: `${URL0}/og-image.png`,
      author: { '@id': `${URL0}/about#steve` }, publisher: { '@id': `${URL0}/#org` }, datePublished: p.published || p.updated, dateModified: p.updated,
      mainEntityOfPage: { '@id': `${p.url}#webpage` }, about: { '@id': `${URL0}/#app` }, keywords: p.keyword, inLanguage: 'en-US',
    })
    nodes.push(APP)
  }
  if (p.layout === 'guides') { nodes.push(APP); for (const g of GUIDES) nodes.push(guideVideoLd(g)) }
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
function header(p) {
  const links = NAV.map(n => `<a href="${n.href}"${n.href === p.path ? ' aria-current="page"' : ''}>${n.label}</a>`).join('')
  return `<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap">
  <a class="brand" href="/" aria-label="${NAME} home">${ICON(40)}<b>MicDrop</b></a>
  <nav class="nav" aria-label="Main">${links}</nav>
  <a class="btn-mini" href="${['home', 'article', 'guides'].includes(p.layout) ? '#signup' : '/#signup'}" data-confetti>Get notified</a>
  <button class="menu-btn" type="button" aria-label="Open menu" aria-controls="menu" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg></button>
</div></header>
<div class="sheet" id="menu" aria-hidden="true"><div class="sheet-bg" data-close></div>
  <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="Menu"><div class="sheet-grip"></div>
  <nav aria-label="Menu">${[{ href: '/', label: 'Home' }, ...NAV, ...SITE.moreNav].map(n => `<a href="${n.href}">${n.label}</a>`).join('')}</nav>
  <button class="close" type="button" data-close>Close</button></div></div>`
}
function footer() {
  const col = (t, items) => `<div><h2>${t}</h2><ul>${items.map(([h, l]) => `<li><a href="${h}">${l}</a></li>`).join('')}</ul></div>`
  // "Analytics choices" opens the opt-out panel (src/js/analytics.js); without JavaScript it goes to the privacy section.
  return `<footer class="foot"><div class="wrap">
  <div class="foot-grid">
    <div><a class="brand" href="/" aria-label="${NAME} home">${ICON(40)}<b>MicDrop</b></a>
      <p style="margin-top:12px">${NAME} turns any room into a karaoke stage, with party games and Party Rooms guests join from their phones. Made by ${SITE.org}.</p>
      <p><a href="mailto:${SITE.email}">${SITE.email}</a></p></div>
    ${col('Party guides', [['/karaoke-at-home', 'Karaoke at home'], ['/karaoke-on-tv', 'Karaoke on TV'], ['/karaoke-party', 'Host a karaoke party'], ['/karaoke-party-games', 'Karaoke party games'], ['/karaoke-roulette', 'Karaoke Roulette']])}
    ${col('The app', [['/#features', 'Features'], ['/#pricing', 'Free vs Pro Host'], ['/guides', 'Video guides'], ['/join', 'Join a Party Room'], ['/#signup', 'Get notified at launch']])}
    ${col('About', [['/about', 'About'], ['/support', 'Support'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/sound-credits', 'Sound credits'], ['/press', 'Press kit']])}
  </div>
  <p><a class="ac-link" href="/privacy#9-website-analytics" data-analytics-choices>Analytics choices</a></p>
  <p class="legal">© 2026 ${SITE.org}. ${NAME} plays karaoke videos through YouTube’s official player, so ads may play for people without YouTube Premium. ${NAME} does not host any music or video and is not affiliated with or endorsed by YouTube or Google. YouTube is a trademark of Google LLC.</p>
</div></footer>`
}
const signup = () => read('templates/signup.html')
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
<meta name="author" content="${p.layout === 'article' ? `${SITE.author}, ${SITE.org}` : SITE.org}">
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
<meta property="og:image" content="${URL0}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${NAME}: the karaoke party app that turns any room into a stage">
<meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(p.ogTitle || title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${URL0}/og-image.png">
<script type="application/ld+json">${graph(p)}</script>
<script>document.documentElement.classList.add('js')</script>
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

const crumbsHtml = p => `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li aria-current="page">${esc(p.crumb)}</li></ol></nav>`
const fmtDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
const byline = p => `<p class="byline">${ICON(36)}<span>By <b>${SITE.author}</b>, ${SITE.org}</span><span>Last updated <time datetime="${p.updated}">${fmtDate(p.updated)}</time></span></p>`
const relatedHtml = p => {
  const rel = (p.related || '').split(',').map(s => s.trim()).filter(Boolean).map(s => bySlug[s]).filter(Boolean)
  return rel.length ? `<section class="wrap" aria-labelledby="more-h" style="padding-bottom:clamp(56px,8vw,96px)"><h2 id="more-h" style="font-size:clamp(24px,3vw,32px)">Keep the party going</h2><div class="related">${rel.map(r => `<a class="rel" href="/${r.slug}"><b>${r.crumb}</b><span>${esc(r.teaser || r.description)}</span></a>`).join('')}</div></section>` : ''
}

// Article body: insert a CTA band after the 3rd H2, add a wheel where <!-- wheel --> sits
function articleBody(p) {
  let html = p.bodyHtml
  let n = 0
  html = html.replace(/<h2 /g, m => (++n === 4 ? `<div class="cta-band"><p>${NAME} is coming soon to iPhone, iPad, Android and the web.</p><a class="btn btn-gold" href="#signup" data-confetti>Get notified at launch</a></div>\n${m}` : m))
  html = html.replace('<!-- wheel -->', wheelHtml(SITE.genres, 'sm', 'Try the wheel: it picks a genre, you pick the song.'))
  return html
}
function wheelHtml(labels, size = '', cap = '', prefix = '') {
  return `<div class="wheel-zone ${size}" data-wheel="${esc(labels.join('|'))}"${prefix ? ` data-prefix="${prefix}"` : ''} role="group" aria-label="Karaoke Roulette wheel demo">
  <div class="halo" aria-hidden="true"></div>
  <div class="wheel" aria-hidden="true"><svg viewBox="-110 -110 220 220"></svg></div>
  <svg class="pointer" viewBox="0 0 44 58" aria-hidden="true"><defs><linearGradient id="pg${size}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD27A"/><stop offset="1" stop-color="#D99B26"/></linearGradient></defs><path d="M22 56 4 14a18 18 0 1 1 36 0z" fill="url(#pg${size})" stroke="#ffffff66" stroke-width="2"/><circle cx="22" cy="16" r="6" fill="#0F172A"/></svg>
  <div class="hub" aria-hidden="true"><img src="/img/icon-320.webp" width="160" height="160" alt="" loading="lazy"></div>
  <div class="result" role="status" aria-live="polite"></div>
  <button class="spin-btn" type="button">SPIN THE ROULETTE</button>
  ${cap ? `<p class="wheel-cap">${cap}</p>` : ''}
</div>`
}

// ---------------------------------------------------------------- layouts
function renderArticle(p) {
  const toc = [...p.bodyHtml.matchAll(/<h2 id="([^"]+)">(.*?)<\/h2>/g)]
  return shell(p, `<section class="page-hero ${p.accent ? 'a-' + p.accent : 'a-gold'}"><div class="wrap">
  ${crumbsHtml(p)}
  <h1>${p.h1}</h1>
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
    <div class="aside-card cta"><h2>Coming soon</h2><p>${NAME}: songbook, Roulette, Showdown and Party Rooms in one app. Free, with a one-time $4.99 Pro Host.</p><a class="btn btn-gold" href="#signup" data-confetti>Get notified</a></div>
  </aside>
</div>
${relatedHtml(p)}
${signup()}`)
}
function renderTrust(p) {
  return shell(p, `<section class="page-hero a-${p.accent || 'gold'}"><div class="wrap">
  ${crumbsHtml(p)}
  <h1>${p.h1}</h1>
  ${p.subtitle ? `<p class="lede">${inline(p.subtitle)}</p>` : ''}
</div></section>
<div class="wrap doc a-${p.accent || 'gold'}"><div class="prose">${p.leadHtml}${p.bodyHtml}${p.faq.length ? `<h2 id="faq">Frequently asked questions</h2>${faqHtml(p)}` : ''}</div></div>`)
}
function renderGuides(p) {
  const cards = GUIDES.map(g => `<article class="guide rv" id="${g.id}">
  <button class="facade" type="button" data-video="${SITE.guideBase}${g.file}.mp4" data-captions="/captions/${g.file}.vtt" data-poster="/img/${g.poster}.webp" aria-label="Play ${esc(g.title)} (${g.length})">
    <img src="/img/${g.poster}.webp" width="960" height="540" alt="" loading="lazy" decoding="async"><span class="play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="#1a1205"><path d="M6 4l14 8-14 8z"/></svg></span><span class="len">${g.length}</span>
  </button>
  <div class="guide-body">
    <h2>${g.emoji} ${esc(g.title)}</h2>
    <p class="desc">${esc(g.description)}</p>
    <ol>${g.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <details><summary>Read the full transcript</summary><div class="transcript"><p>${esc(g.transcript)}</p></div></details>
  </div>
</article>`).join('\n')
  return shell(p, `<section class="page-hero a-cyan"><div class="wrap">
  ${crumbsHtml(p)}
  <h1>${p.h1}</h1>
  <div class="answer">${p.leadHtml}</div>
</div><div class="eqbar" aria-hidden="true">${'<i></i>'.repeat(7)}</div></section>
<section class="wrap" style="padding:clamp(32px,5vw,56px) 0 clamp(56px,8vw,96px)" aria-label="Guide videos"><div class="guide-grid">${cards}</div>
<p class="fineprint">Each video has captions burned in. The guides play from our own storage, not YouTube.</p></section>
${signup()}`)
}
function renderHome(p) {
  let h = read('templates/home.html')
  h = h.replace('{{wheel}}', wheelHtml(SITE.genres, '', 'Try it: Karaoke Roulette picks the genre, you sing the song.'))
    .replace('{{faq}}', faqHtml(p)).replace('{{signup}}', signup())
    .replace(/\{\{hero\.(\w+)\}\}/g, (_, k) => SITE.hero[k])
    .replace('{{genres}}', SITE.genres.map(g => `<div class="genre">${esc(g)}<span>${SITE.genreCounts[g]}</span></div>`).join(''))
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

// ---------------------------------------------------------------- render
const R = { home: renderHome, article: renderArticle, trust: renderTrust, guides: renderGuides, notfound: renderNotFound }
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
    const m = read('templates/home.html').replace('{{wheel}}', '').replace('{{faq}}', faqHtml(p)).replace('{{signup}}', '').replace('{{genres}}', SITE.genres.map(g => `<li>${g} (${SITE.genreCounts[g]} tracks)</li>`).join(''))
    body = htmlToMd(m.replace(/<div class="ticker"[\s\S]*?<\/div>/, ''))
  } else if (p.layout === 'guides') {
    body = `# ${strip(p.h1)}\n\n${p.lead}\n\n` + GUIDES.map(g => `## ${g.title} (${g.length})\n\n${g.description}\n\nVideo: ${SITE.guideBase}${g.file}.mp4\n\n${g.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n### Transcript\n\n${g.transcript}\n`).join('\n')
  } else {
    body = `# ${strip(p.h1)}\n\n${p.layout === 'article' ? `By ${SITE.author}, ${SITE.org}. Last updated ${p.updated}.\n\n` : ''}${p.lead}\n\n${p.bodyMd.replace(/<!-- wheel -->\n?/g, '').replace(/<[^>]+>/g, '')}\n` + (p.faq.length ? `\n## Frequently asked questions\n\n${p.faq.map(f => `### ${f.q}\n\n${htmlToMd(f.a)}\n`).join('\n')}` : '')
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
    <lastmod>${p.updated}</lastmod>${p.layout === 'guides' ? GUIDES.map(g => `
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
    <lastmod>${BUILD_DATE}</lastmod>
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
const FACTS = read('content/_llms-facts.md').trim()
emit('llms.txt', `# ${NAME}

> ${SITE.appDescription}

${FACTS}

## Party guides

${indexable.filter(p => p.layout === 'article').map(pageLine).join('\n')}

## The app

${indexable.filter(p => ['home', 'guides'].includes(p.layout)).map(pageLine).join('\n')}${HAS_PLAY ? `
- [Sing in the browser](${URL0}/play/): the free browser version. Add ?song=<song id> to open one song ready to sing, or ?night=80s for a ready-made set.` : ''}
- [Join a Party Room](${URL0}/join): the web page guests use to join a room by its 4-letter code. No app needed.

## About and policies

${indexable.filter(p => p.layout === 'trust').map(pageLine).join('\n')}

## Optional

- [Full text of every page](${URL0}/llms-full.txt)
`)
emit('llms-full.txt', `# ${NAME}: full text\n\n> ${SITE.appDescription}\n\n${FACTS}\n\n` + mirrors.map(({ f }) => readFileSync(join(OUT, f), 'utf8').replace(/^---[\s\S]*?---\n\n/, '')).map((t, i) => `\n\n---\n\nSource: ${mirrors[i].p.url}\n\n${t}`).join(''))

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
/llms-full.txt
  Content-Type: text/plain; charset=utf-8
${mirrors.map(({ p, f }) => `/${f}\n  Content-Type: text/markdown; charset=utf-8\n  Link: <${p.url}>; rel="canonical"`).join('\n')}
`)

writeFileSync(manifest, JSON.stringify(generated.sort(), null, 1))

// ---------------------------------------------------------------- naming rule guard
const bad = /\bmic ?drop karaoke\b/i
for (const f of generated) { const s = readFileSync(join(OUT, f), 'utf8'); if (bad.test(s)) throw new Error(`NAMING RULE: ${f} says "${s.match(bad)[0]}". Use "${NAME}".`) }
console.log(`Built ${pages.length} pages, ${mirrors.length} markdown mirrors. CSS ${CSS}, JS ${JS}`)
