/* MicDrop Party Karaoke: website analytics and consent (marketing pages only).
   Google Analytics 4 (G-J66PHK896B) and Microsoft Clarity (zrj96j0i7i). These are public IDs, not secrets.

   - EU/EEA, UK, Switzerland and Canada: nothing loads and nothing is stored until the visitor taps Accept.
   - Everywhere else: analytics load after the page is idle, with an opt-out under "Analytics choices".
   - Global Privacy Control or Do Not Track: an automatic opt-out everywhere. Nothing ever loads.
   - The region comes from /api/region (Netlify geo, no cookies). If that fails we ask first.
   - Never runs on /play, /join, /join/* or /player.html (build.mjs doesn't put it there either).
   - The choice is kept in localStorage under "mdpk-analytics": "granted" or "denied".
   Custom events (no personal data) go through window.mdpkTrack and only fire with consent. */
;(() => {
  'use strict'
  if (/^\/(play|join)(\/|$)|^\/player(\.html)?$/.test(location.pathname)) return

  const GA = 'G-J66PHK896B', CLARITY = 'zrj96j0i7i', KEY = 'mdpk-analytics'
  const W = window, D = document
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const signal = (navigator.globalPrivacyControl === true) || [navigator.doNotTrack, W.doNotTrack, navigator.msDoNotTrack].some(v => v === '1' || v === 'yes')
  const store = {
    get() { try { return localStorage.getItem(KEY) } catch { return null } },
    set(v) { try { v == null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, v) } catch {} },
  }

  // Google Consent Mode v2: everything denied until we say otherwise. gtag.js is not loaded yet.
  W.dataLayer = W.dataLayer || []
  function gtag() { W.dataLayer.push(arguments) }
  W.gtag = W.gtag || gtag
  gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' })

  let granted = false, scheduled = false, loaded = false, region = null, banner = null

  // Preview testing only: ?simulate-region=eea_uk_ca|other (the server ignores it in production).
  const sim = (() => { try { const q = new URLSearchParams(location.search).get('simulate-region'); if (q) sessionStorage.setItem('mdpk-sim', q); return sessionStorage.getItem('mdpk-sim') } catch { return null } })()
  const getRegion = () => region ? Promise.resolve(region)
    : fetch('/api/region' + (sim ? '?simulate=' + encodeURIComponent(sim) : ''), { cache: 'no-store' })
      .then(r => r.ok ? r.json() : {}).then(j => (region = j.region === 'other' ? 'other' : 'eea_uk_ca'))
      .catch(() => (region = 'eea_uk_ca'))

  const whenIdle = fn => {
    // Start on the first scroll, tap or key press, or 5 s after the page has loaded, whichever comes
    // first, so the tags never compete with the page while it is starting up.
    let done = false
    const evs = ['pointerdown', 'keydown', 'scroll', 'touchstart']
    const run = () => {
      if (done) return
      done = true
      evs.forEach(e => removeEventListener(e, run, true))
      'requestIdleCallback' in W ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 0)
    }
    evs.forEach(e => addEventListener(e, run, { capture: true, passive: true, once: true }))
    const later = () => setTimeout(run, 5000)
    D.readyState === 'complete' ? later() : addEventListener('load', later, { once: true })
  }
  // The banner waits until the page has loaded and the browser is idle, so it never slows start-up.
  const afterLoad = fn => {
    const go = () => ('requestIdleCallback' in W ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 300))
    D.readyState === 'complete' ? go() : addEventListener('load', go, { once: true })
  }
  const addScript = src => { const s = D.createElement('script'); s.async = true; s.src = src; D.head.appendChild(s) }

  function load() {
    if (!granted || loaded) return
    loaded = true
    gtag('js', new Date())
    gtag('config', GA, { allow_google_signals: false, allow_ad_personalization_signals: false })
    addScript('https://www.googletagmanager.com/gtag/js?id=' + GA)
    // Clarity: queue its consent signal before its script runs, so it starts with consent already set.
    W.clarity = W.clarity || function () { (W.clarity.q = W.clarity.q || []).push(arguments) }
    W.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' })
    addScript('https://www.clarity.ms/tag/' + CLARITY)
  }

  function grant() {
    if (signal || granted) return
    granted = true
    W['ga-disable-' + GA] = false
    gtag('consent', 'update', { analytics_storage: 'granted' })
    if (loaded) W.clarity && W.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' })
    else if (!scheduled) { scheduled = true; whenIdle(load) }
  }

  function revoke() {
    granted = false
    W['ga-disable-' + GA] = true
    gtag('consent', 'update', { analytics_storage: 'denied' })
    if (W.clarity) { W.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' }); W.clarity('consent', false) }
    // Remove the first-party cookies GA4 and Clarity set on this site.
    const host = location.hostname.replace(/^www\./, '')
    D.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => /^(_ga|_ga_.*|_gid|_clck|_clsk)$/.test(n)).forEach(n => {
      for (const dom of ['', '; domain=' + host, '; domain=.' + host]) D.cookie = n + '=; Max-Age=0; path=/' + dom
    })
  }

  /* ---------- custom events: no personal data, only with consent ---------- */
  W.mdpkTrack = (name, params) => { if (granted && !signal) gtag('event', name, params || {}) }
  D.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]')
    if (!a) return
    if (/apps\.apple\.com/.test(a.href)) W.mdpkTrack('app_store_click', { link_location: a.dataset.where || 'page' })
    else if (/play\.google\.com/.test(a.href)) W.mdpkTrack('play_store_click', { link_location: a.dataset.where || 'page' })
  })

  /* ---------- the banner (EU/EEA, UK, Switzerland, Canada) ---------- */
  function choose(v) {
    store.set(v)
    v === 'granted' ? grant() : revoke()
    hideBanner(v)
    syncPanel()
  }
  function showBanner() {
    if (banner || signal) return
    banner = D.createElement('section')
    banner.className = 'cb'
    banner.setAttribute('aria-label', 'Analytics choices')
    banner.innerHTML = `<div class="cb-card">
  <span class="cb-mic" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/></svg></span>
  <div class="cb-txt"><p class="cb-h">Mic check: can we count visits?</p>
  <p>We’d like to use Google Analytics and Microsoft Clarity to see how people use this site, so we can make MicDrop Party Karaoke better. No ads, and we never sell data. <a href="/privacy#9-website-analytics">Privacy policy</a></p></div>
  <div class="cb-btns"><button type="button" class="cb-btn" data-choice="denied">Decline</button><button type="button" class="cb-btn" data-choice="granted">Accept</button></div>
</div>`
    banner.addEventListener('click', e => { const b = e.target.closest('[data-choice]'); if (b) choose(b.dataset.choice) })
    const skip = D.querySelector('.skip') // right after the skip link in tab order, so keyboard users reach it first
    skip && skip.parentNode === D.body ? skip.after(banner) : D.body.prepend(banner)
    // Let the footer scroll clear of the banner. Padding at the very end of the page moves nothing on screen.
    const pad = () => { if (banner) D.body.style.paddingBottom = banner.offsetHeight + 24 + 'px' }
    requestAnimationFrame(() => { banner.classList.add('in'); pad() })
    addEventListener('resize', pad, { passive: true })
  }
  function hideBanner(v) {
    if (!banner) return
    const b = banner; banner = null
    D.body.style.paddingBottom = ''
    b.classList.add(v === 'granted' ? 'yes' : 'no')
    b.classList.remove('in')
    setTimeout(() => b.remove(), reduce ? 0 : 520)
  }

  /* ---------- "Analytics choices" panel (every visitor, from the footer) ---------- */
  let panel = null, opener = null
  function syncPanel() {
    if (!panel) return
    const sw = panel.querySelector('[role=switch]')
    sw.setAttribute('aria-checked', String(granted && !signal))
    panel.querySelector('.ac-state').textContent = signal ? 'Off: your browser asks sites not to track you (Global Privacy Control or Do Not Track), so we never load analytics.' : granted ? 'On. Thanks for helping us make the site better.' : 'Off. Nothing is loaded and nothing new is collected.'
  }
  function openPanel(from) {
    opener = from
    if (!panel) {
      panel = D.createElement('div')
      panel.className = 'ac'
      panel.innerHTML = `<div class="ac-bg" data-close></div>
<div class="ac-card" role="dialog" aria-modal="true" aria-labelledby="ac-h">
  <div class="sheet-grip" aria-hidden="true"></div>
  <h2 id="ac-h">Analytics choices</h2>
  <p>MicDrop Party Karaoke uses Google Analytics and Microsoft Clarity on this website only, never in the app or on the Party Room join page. They show us which pages help people and where the site gets confusing. No ads, no selling data.</p>
  <button type="button" class="ac-sw" role="switch" aria-checked="false" aria-describedby="ac-state"${signal ? ' disabled' : ''}><span class="ac-lbl">Allow analytics</span><span class="ac-knob" aria-hidden="true"><i></i></span></button>
  <p class="ac-state" id="ac-state" aria-live="polite"></p>
  <p class="ac-more"><a href="/privacy#9-website-analytics">How we use analytics</a></p>
  <button type="button" class="ac-done" data-close>Done</button>
</div>`
      D.body.appendChild(panel)
      panel.addEventListener('click', e => {
        if (e.target.closest('[data-close]')) return closePanel()
        if (!e.target.closest('.ac-sw') || signal) return
        if (granted) { store.set('denied'); revoke(); syncPanel() }
        else getRegion().then(r => { store.set(r === 'other' ? null : 'granted'); grant(); hideBanner('granted'); syncPanel() })
      })
      panel.addEventListener('keydown', e => {
        if (e.key === 'Escape') return closePanel()
        if (e.key !== 'Tab') return
        const f = [...panel.querySelectorAll('button:not([disabled]),a[href]')], first = f[0], last = f[f.length - 1]
        if (e.shiftKey && D.activeElement === first) { e.preventDefault(); last.focus() } else if (!e.shiftKey && D.activeElement === last) { e.preventDefault(); first.focus() }
      })
    }
    syncPanel()
    panel.classList.add('open')
    requestAnimationFrame(() => (panel.querySelector('.ac-sw:not([disabled])') || panel.querySelector('.ac-done')).focus())
  }
  function closePanel() {
    if (!panel) return
    panel.classList.remove('open')
    opener && opener.focus()
  }
  D.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('[data-analytics-choices]')
    if (a) { e.preventDefault(); openPanel(a) }
  })

  /* ---------- start ---------- */
  const choice = store.get()
  if (signal) return
  if (choice === 'granted') grant()
  else if (choice !== 'denied') getRegion().then(r => (r === 'other' ? grant() : afterLoad(showBanner)))
})()
