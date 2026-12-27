/* MicDrop Party Karaoke site script. No trackers, no cookies, no third-party code. */
(() => {
  const doc = document.documentElement
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]

  /* ---------- confetti: one canvas, capped, stops when done ---------- */
  let cv, cx, P = [], raf = 0
  function fit() { const d = Math.min(devicePixelRatio || 1, 2); cv.width = innerWidth * d; cv.height = innerHeight * d; cx.setTransform(d, 0, 0, d, 0, 0) }
  function burst(x, y, n = 90) {
    if (!cv) { cv = document.createElement('canvas'); cv.id = 'fx'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv); cx = cv.getContext('2d'); fit(); addEventListener('resize', fit) }
    if (reduce) n = Math.min(n, 16)
    const pal = ['#FFD27A', '#D99B26', '#22E4FF', '#FF2BD6', '#8B5CF6', '#ffffff']
    for (let i = 0; i < n && P.length < 260; i++) {
      const a = Math.random() * Math.PI * 2, sp = (reduce ? 2 : 5) + Math.random() * (reduce ? 2 : 9)
      P.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 4, r: Math.random() * 360, vr: (Math.random() - .5) * 18, w: 5 + Math.random() * 6, h: 8 + Math.random() * 8, c: pal[i % pal.length], life: 1 })
    }
    if (!raf) raf = requestAnimationFrame(step)
  }
  function step() {
    cx.clearRect(0, 0, innerWidth, innerHeight)
    P = P.filter(p => p.life > 0 && p.y < innerHeight + 40)
    for (const p of P) {
      p.vy += .28; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life -= .009
      cx.save(); cx.globalAlpha = Math.max(p.life, 0); cx.translate(p.x, p.y); cx.rotate(p.r * Math.PI / 180); cx.fillStyle = p.c
      cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r / 30))); cx.restore()
    }
    raf = P.length ? requestAnimationFrame(step) : (cx.clearRect(0, 0, innerWidth, innerHeight), 0)
  }
  const centre = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }
  document.addEventListener('click', e => { const t = e.target.closest('[data-confetti]'); if (t) burst(...centre(t), 90) })

  /* ---------- header: solid after the hero ---------- */
  const top = $('.top')
  if (top && document.body.classList.contains('home')) {
    const onScroll = () => top.classList.toggle('solid', scrollY > 40)
    addEventListener('scroll', onScroll, { passive: true }); onScroll()
  }

  /* ---------- hero loop: 720 on narrow screens, poster only for reduced motion ---------- */
  const v = $('#hero-video')
  if (v && !reduce && !(navigator.connection && navigator.connection.saveData)) {
    const start = () => {
      const narrow = innerWidth < 768
      const srcs = narrow ? [[v.dataset.src720, 'video/mp4']] : [[v.dataset.webm, 'video/webm'], [v.dataset.src1080, 'video/mp4']]
      for (const [src, type] of srcs) { const s = document.createElement('source'); s.src = src; s.type = type; v.append(s) }
      v.addEventListener('playing', () => v.classList.add('on'), { once: true })
      v.load(); v.play().catch(() => {})
    }
    const later = () => ('requestIdleCallback' in window ? requestIdleCallback(start, { timeout: 2500 }) : setTimeout(start, 800))
    document.readyState === 'complete' ? later() : addEventListener('load', later, { once: true })
    document.addEventListener('visibilitychange', () => { if (v.classList.contains('on')) document.hidden ? v.pause() : v.play().catch(() => {}) })
  }
  const spot = $('#spot')
  if (spot && !reduce && matchMedia('(pointer:fine)').matches) addEventListener('pointermove', e => { spot.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)` }, { passive: true })

  /* ---------- Get Pro: iPhone and iPad go to the App Store, everyone else to the web checkout (iPads say they are Macs) ---------- */
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) for (const a of $$('[data-ios]')) a.href = a.dataset.ios

  /* ---------- phone menu: a tap outside or Escape closes it ---------- */
  const menu = $('.menu')
  if (menu) {
    document.addEventListener('click', e => { if (menu.open && !menu.contains(e.target)) menu.open = false })
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { menu.open = false; $('summary', menu).focus() } })
  }


  /* ---------- songbook: titles and artists, loaded the first time someone plays ---------- */
  let book
  const songs = () => (book ??= fetch('/api/songs.json').then(r => (r.ok ? r.json() : Promise.reject())).then(j => j.songs).catch(() => { book = undefined; return [] }))
  // 'page' is a hand-picked list: exactly the songs shown on this page
  const onPage = () => new Set($$('.song a').map(a => a.href.split('song=')[1]))
  const poolOf = (all, name) => (name === 'page' ? (ids => all.filter(s => ids.has(s.id)))(onPage()) : name === 'starters' ? all.filter(s => s.party_starter) : all.filter(s => s.genre === name))
  const any = a => a[Math.floor(Math.random() * a.length)]
  const text = (tag, t) => { const e = document.createElement(tag); e.textContent = t; return e }

  /* ---------- roulette wheels ---------- */
  const COLS = ['#FF2BD6', '#22E4FF', '#8B5CF6', '#D99B26']
  $$('[data-wheel]').forEach(zone => {
    const labels = zone.dataset.wheel.split('|'), N = labels.length, seg = 360 / N, R = 100
    const wheel = $('.wheel', zone), face = $('svg', wheel), btn = $('.spin-btn', zone), res = $('.result', zone), ptr = $('.pointer', zone), ticket = zone.dataset.prefix ? null : $('.wheel-song', zone)
    const prefix = zone.dataset.prefix || 'You’re singing'
    let s = '<defs><radialGradient id="sh' + N + '" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient></defs>'
    s += `<circle r="${R + 8}" fill="#0F172A" stroke="#D99B26" stroke-width="5"/>`
    labels.forEach((g, i) => {
      const a0 = (i * seg - 90 - seg / 2) * Math.PI / 180, a1 = ((i + 1) * seg - 90 - seg / 2) * Math.PI / 180
      const c = COLS[i % COLS.length], ink = c === '#22E4FF' || c === '#D99B26' ? '#0F172A' : '#fff'
      s += `<path d="M0 0L${(R * Math.cos(a0)).toFixed(2)} ${(R * Math.sin(a0)).toFixed(2)}A${R} ${R} 0 0 1 ${(R * Math.cos(a1)).toFixed(2)} ${(R * Math.sin(a1)).toFixed(2)}Z" fill="${c}" stroke="#0F172A" stroke-width="1.4"/>`
      s += `<text transform="rotate(${i * seg}) translate(0 -70)" text-anchor="middle" dominant-baseline="middle" font-family="Unbounded,sans-serif" font-weight="800" font-size="${g.length > 7 ? 7.5 : g.length > 5 ? 9 : 11}" fill="${ink}">${g.replace(/&/g, '&amp;')}</text>`
    })
    s += `<circle r="${R}" fill="url(#sh${N})"/>`
    for (let i = 0; i < 30; i++) { const a = i * 12 * Math.PI / 180; s += `<circle class="bulb" cx="${((R + 4) * Math.cos(a)).toFixed(2)}" cy="${((R + 4) * Math.sin(a)).toFixed(2)}" r="1.9" fill="${i % 2 ? '#FFD27A' : '#fff'}"/>` }
    face.innerHTML = s
    if (!reduce) {
      const bulbs = $$('.bulb', face); let t = 0, timer = 0
      const io = new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting) timer = setInterval(() => { t ^= 1; bulbs.forEach((b, i) => { b.style.opacity = (i + t) % 2 ? 1 : .35 }) }, 380) })
      io.observe(zone)
    }
    let angle = 0, last = -1
    btn.addEventListener('click', () => {
      btn.disabled = true; res.classList.remove('show'); if (ticket) ticket.hidden = true
      const library = ticket ? songs() : null
      const m = new DOMMatrix(getComputedStyle(wheel).transform); const now = Math.atan2(m.b, m.a) * 180 / Math.PI
      wheel.classList.add('go'); wheel.style.transition = 'none'; wheel.style.transform = `rotate(${now}deg)`; angle = now
      let pick = Math.floor(Math.random() * N); if (pick === last) pick = (pick + 1 + Math.floor(Math.random() * (N - 1))) % N; last = pick   // no repeats, like the app
      const target = 360 - pick * seg + (Math.random() - .5) * seg * .6
      const end = angle - ((angle % 360) + 360) % 360 + (reduce ? 0 : 6) * 360 + target + 360
      const dur = reduce ? 500 : 4200
      requestAnimationFrame(() => requestAnimationFrame(() => { wheel.style.transition = `transform ${dur}ms cubic-bezier(.12,.75,.12,1)`; wheel.style.transform = `rotate(${end}deg)` }))
      if (!reduce) {
        let w0 = -1; const t0 = performance.now()
        ;(function loop() {
          const mm = new DOMMatrix(getComputedStyle(wheel).transform); const a = Math.atan2(mm.b, mm.a) * 180 / Math.PI
          const w = Math.floor(((a + 360 + seg / 2) % 360) / seg)
          if (w !== w0) { w0 = w; ptr.classList.remove('tick'); ptr.getBoundingClientRect(); ptr.classList.add('tick'); navigator.vibrate?.(4) }
          if (performance.now() - t0 < dur) requestAnimationFrame(loop)
        })()
      }
      setTimeout(() => {
        res.innerHTML = `<small>${prefix.toUpperCase()}</small>${labels[pick].replace(/&/g, '&amp;')}`; res.classList.add('show')
        burst(...centre(wheel), 140); navigator.vibrate?.([12, 40, 18])
        btn.disabled = false; btn.textContent = btn.dataset.again || 'SPIN AGAIN'
        const genre = labels[pick]
        library?.then(all => {
          const s = any(poolOf(all, genre)); if (!s || btn.disabled) return
          const box = document.createElement('span'); box.append(text('b', s.title), text('small', s.artist))
          ticket.replaceChildren(box, text('i', 'Sing it ▶')); ticket.href = `/play/?song=${s.id}`; ticket.hidden = false
        })
      }, dur + 40)
    })
  })

  /* ---------- Setlist Slots: three reels, three songs, one tap to sing the set ---------- */
  $$('[data-slots]').forEach(box => {
    const reels = $$('.reel', box), pull = $('[data-pull]', box), set = $('[data-set]', box), say = $('[data-slots-say]', box)
    const pool = box.dataset.slots; let busy = false
    const cell = s => { const c = document.createElement('div'); c.className = 'cell'; c.append(text('b', s.title), text('span', s.artist)); return c }
    async function spin() {
      if (busy) return
      busy = true; pull.disabled = true
      const list = poolOf(await songs(), pool)
      if (list.length < 3) { busy = false; pull.disabled = false; say.textContent = 'The songbook did not load. Try again.'; return }
      box.classList.add('spinning')
      const picks = []; while (picks.length < 3) { const s = any(list); if (!picks.includes(s)) picks.push(s) }
      navigator.vibrate?.(14)
      await Promise.all(reels.map((reel, i) => new Promise(done => {
        const strip = $('.strip', reel), h = reel.clientHeight, spins = reduce ? 0 : 12 + i * 7
        const land = () => { strip.replaceChildren(cell(picks[i])); strip.style.transform = ''; reel.classList.remove('hit'); reel.getBoundingClientRect(); reel.classList.add('hit'); navigator.vibrate?.(18); if (!reduce) burst(...centre(reel), 22); done() }
        if (!spins) return land()
        strip.append(...Array.from({ length: spins }, () => cell(any(list))), cell(picks[i]))
        const a = strip.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-(spins + 1) * h}px)` }], { duration: 1100 + i * 520, easing: 'cubic-bezier(.15,.6,.1,1)', fill: 'forwards' })
        a.finished.catch(() => {}).then(() => { land(); a.cancel() })
      })))
      set.href = `/play/?queue=${picks.map(s => s.id).join(',')}`
      say.textContent = `Your set: ${picks.map(s => `${s.title} by ${s.artist}`).join(', ')}.`
      box.classList.remove('spinning'); busy = false; pull.disabled = false; pull.textContent = '🎰 Pull again'
      burst(...centre(box), 120)
    }
    pull.addEventListener('click', spin)
  })

  /* ---------- song lists: find a song without leaving the page ---------- */
  const tools = $('.song-tools')
  if (tools) {
    const q = $('input', tools), star = $('[data-stars]', tools), rows = $$('.song'), count = $('.count', tools), none = $('.none')
    const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '')
    rows.forEach(r => { r.dataset.t = plain(r.dataset.t) })
    const run = () => {
      const words = plain(q.value).split(/\s+/).filter(Boolean), only = star?.getAttribute('aria-pressed') === 'true'
      let n = 0
      rows.forEach(r => { const ok = (!only || 'star' in r.dataset) && words.every(w => r.dataset.t.includes(w)); r.hidden = !ok; n += ok })
      count.textContent = words.length || only ? `${n} song${n === 1 ? '' : 's'}` : ''; none.hidden = n > 0
    }
    tools.hidden = false; q.addEventListener('input', run)
    star?.addEventListener('click', () => { star.setAttribute('aria-pressed', String(star.getAttribute('aria-pressed') !== 'true')); run() })
  }

  /* ---------- headlines land word by word (the text itself stays whole for readers and search) ---------- */
  if (!reduce) $$('.sec .rv h2').forEach(h => {
    if (h.classList.contains('glitch')) return
    let i = 0
    const wrap = node => [...node.childNodes].forEach(c => {
      if (c.nodeType === 3) c.replaceWith(...c.textContent.split(/(\s+)/).filter(Boolean).map(t => { if (!t.trim()) return document.createTextNode(' '); const w = text('span', t); w.className = 'w'; w.style.setProperty('--i', i++); return w }))
      else if (c.nodeType === 1 && c.classList.contains('kw')) { c.classList.add('w'); c.style.setProperty('--i', i++) } else if (c.nodeType === 1) wrap(c)
    })
    wrap(h)
  })

  /* ---------- jump links (/#pricing): lay the whole page out first, so the heading lands in the right place ---------- */
  document.addEventListener('click', e => { if (e.target.closest?.('a[href*="#"]')) document.documentElement.classList.add('full-layout') }, true)

  /* ---------- sing bar: on phones, once the first button has scrolled away and until the sign-up ---------- */
  const hero = $('.hero-tiles') || $('.ctas'), end = $('#signup') || $('.foot')
  if (hero && end && 'IntersectionObserver' in window && !document.body.classList.contains('notfound')) {
    const bar = document.createElement('div'); bar.className = 'singbar'; bar.inert = true
    const link = text('a', '🎤 Play now'); link.className = 'btn btn-gold'; link.href = '/play/'; link.dataset.play = 'singbar'; bar.append(link); document.body.append(bar)
    const seen = new Set()
    const io = new IntersectionObserver(es => {
      // Still to come (a first button below the fold) counts as seen, so the bar never covers the opening words
      es.forEach(e => (e.isIntersecting || (e.target === end) === (e.boundingClientRect.top < 0) ? seen.add(e.target) : seen.delete(e.target)))
      const up = seen.size === 0; bar.classList.toggle('up', up); bar.inert = !up
    })
    io.observe(hero); io.observe(end)
  }

  /* ---------- scroll reveals + count-ups ---------- */
  const rv = $$('.rv')
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); count(e.target) } }), { rootMargin: '0px 0px 12% 0px' })
    rv.forEach(el => io.observe(el))
  } else rv.forEach(el => { el.classList.add('in') })
  function count(root) {
    $$('[data-count]', root).forEach(el => {
      const to = +el.dataset.count, suf = el.dataset.suffix || '', t0 = performance.now(), d = 1400
      ;(function f(t) { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * e) + suf; if (k < 1) requestAnimationFrame(f) })(t0)
    })
  }

  // Analytics events (src/js/analytics.js): no personal data, and they only fire with consent.
  const track = (name, params) => { try { window.mdpkTrack && window.mdpkTrack(name, params) } catch {} }

  document.addEventListener('click', e => { const a = e.target.closest('[data-play]'); if (a) track('play_click', { place: a.dataset.play }) })

  /* ---------- signup: posts to /api/signup (Netlify Function -> MailerLite, double opt-in) ---------- */
  $$('form[data-signup]').forEach(f => {
    const email = $('input[type=email]', f), consent = $('input[name=consent]', f), btn = $('button', f), msg = $('.msg', f)
    const say = (text, kind) => { msg.textContent = text; f.dataset.state = kind; email.setAttribute('aria-invalid', kind === 'bad-email' ? 'true' : 'false') }
    // Invisible bot check: the first real tap, click or key press on the form fetches a signed time
    // stamp, and the server only accepts a sign-up whose stamp is at least 3 seconds old. If someone
    // is quicker than that, the button simply shows "Joining…" for the moment that is left.
    const FRESH = 100 * 60 * 1000, WAIT = 3300
    let touched = false, stamp = null
    const getStamp = () => {
      if (stamp && Date.now() - stamp.asked < FRESH) return stamp
      const s = stamp = { asked: Date.now() }
      s.ready = fetch(f.action, { headers: { accept: 'application/json' }, cache: 'no-store' }).then(r => r.json())
        .then(j => { if (!j.stamp) throw 0; s.at = Date.now(); return j.stamp })
        .catch(() => { if (stamp === s) stamp = null; return '' })
      return s
    }
    ;['pointerdown', 'keydown', 'click', 'input'].forEach(t => f.addEventListener(t, e => { if (e.isTrusted) { touched = true; getStamp() } }, { passive: true }))
    f.addEventListener('submit', async e => {
      e.preventDefault()
      if (f.dataset.state === 'busy') return
      const value = email.value.trim()
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(value)) { say('Please enter a valid email address.', 'bad-email'); email.focus(); return }
      if (!consent.checked) { say('Please tick the box so we can email you.', 'bad-consent'); consent.focus(); return }
      say('', 'busy'); btn.disabled = true; btn.setAttribute('aria-busy', 'true')
      track('signup_submit')
      let ok = false, text = 'Something went wrong. Please try again later.'
      try {
        const s = touched ? getStamp() : null, token = s ? await s.ready : ''
        if (token) await new Promise(done => setTimeout(done, Math.max(0, s.at + WAIT - Date.now())))
        const r = await fetch(f.action, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ email: value, consent: true, trap: $('input[name=trap_q7]', f).value, stamp: token }) })
        const j = await r.json().catch(() => ({}))
        ok = r.ok && j.ok === true; if (!ok) stamp = null
        if (j.message) text = j.message
      } catch {}
      btn.disabled = false; btn.removeAttribute('aria-busy')
      if (ok) {
        say(text, 'done'); email.value = ''; consent.checked = false
        track('signup_success')
        if (!reduce) burst(...centre(btn), 110)
      } else say(text, /valid email/.test(text) ? 'bad-email' : 'error')
    })
  })

  /* ---------- the promo and guide videos: click to load, nothing downloads before that (phones get the smaller promo) ---------- */
  $$('.facade[data-video]').forEach(b => b.addEventListener('click', () => {
    const v = document.createElement('video')
    v.controls = true; v.playsInline = true; v.preload = 'auto'; v.poster = b.dataset.poster
    v.setAttribute('aria-label', b.getAttribute('aria-label').replace(/^Play /, ''))
    v.innerHTML = `<source src="${b.dataset.small && innerWidth < 768 ? b.dataset.small : b.dataset.video}" type="video/mp4"><track kind="captions" srclang="en" label="English" src="${b.dataset.captions}">`
    b.replaceWith(v); v.play().catch(() => {}); v.focus()
    track('guide_video_play', { video_title: v.getAttribute('aria-label') })
  }))
})()
