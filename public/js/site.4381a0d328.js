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

  /* ---------- header: solid after the hero, mobile sheet ---------- */
  const top = $('.top')
  if (top && document.body.classList.contains('home')) {
    const onScroll = () => top.classList.toggle('solid', scrollY > 40)
    addEventListener('scroll', onScroll, { passive: true }); onScroll()
  }
  const sheet = $('#menu'), opener = $('.menu-btn')
  if (sheet && opener) {
    const close = () => { sheet.classList.remove('open'); sheet.setAttribute('aria-hidden', 'true'); opener.setAttribute('aria-expanded', 'false'); opener.focus() }
    opener.addEventListener('click', () => { sheet.classList.add('open'); sheet.removeAttribute('aria-hidden'); opener.setAttribute('aria-expanded', 'true'); $('a', sheet)?.focus() })
    $$('[data-close]', sheet).forEach(b => b.addEventListener('click', close))
    $$('a', sheet).forEach(a => a.addEventListener('click', () => sheet.classList.remove('open')))
    addEventListener('keydown', e => { if (e.key === 'Escape' && sheet.classList.contains('open')) close() })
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

  /* ---------- ticker: duplicate once for a seamless loop ---------- */
  $$('.ticker ul').forEach(ul => { if (!reduce) ul.innerHTML += ul.innerHTML.replace(/<li/g, '<li aria-hidden="true"') })

  /* ---------- roulette wheels ---------- */
  const COLS = ['#FF2BD6', '#22E4FF', '#8B5CF6', '#D99B26']
  $$('[data-wheel]').forEach(zone => {
    const labels = zone.dataset.wheel.split('|'), N = labels.length, seg = 360 / N, R = 100
    const wheel = $('.wheel', zone), face = $('svg', wheel), btn = $('.spin-btn', zone), res = $('.result', zone), ptr = $('.pointer', zone)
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
      btn.disabled = true; res.classList.remove('show')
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
      }, dur + 40)
    })
  })

  /* ---------- scroll reveals + count-ups ---------- */
  const rv = $$('.rv')
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); count(e.target) } }), { rootMargin: '0px 0px -8% 0px' })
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

  /* ---------- signup: posts to /api/signup (Netlify Function -> MailerLite, double opt-in) ---------- */
  $$('form[data-signup]').forEach(f => {
    const email = $('input[type=email]', f), consent = $('input[name=consent]', f), btn = $('button', f), msg = $('.msg', f)
    const say = (text, kind) => { msg.textContent = text; f.dataset.state = kind; email.setAttribute('aria-invalid', kind === 'bad-email' ? 'true' : 'false') }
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
        const r = await fetch(f.action, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ email: value, consent: true, website: $('input[name=website]', f).value }) })
        const j = await r.json().catch(() => ({}))
        ok = r.ok && j.ok === true; if (j.message) text = j.message
      } catch {}
      btn.disabled = false; btn.removeAttribute('aria-busy')
      if (ok) {
        say(text, 'done'); email.value = ''; consent.checked = false
        track('signup_success')
        if (!reduce) burst(...centre(btn), 110)
      } else say(text, /valid email/.test(text) ? 'bad-email' : 'error')
    })
  })

  /* ---------- guide videos: click to load, nothing downloads before that ---------- */
  $$('.facade[data-video]').forEach(b => b.addEventListener('click', () => {
    const v = document.createElement('video')
    v.controls = true; v.playsInline = true; v.preload = 'auto'; v.poster = b.dataset.poster
    v.setAttribute('aria-label', b.getAttribute('aria-label').replace(/^Play /, ''))
    v.innerHTML = `<source src="${b.dataset.video}" type="video/mp4"><track kind="captions" srclang="en" label="English" src="${b.dataset.captions}">`
    b.replaceWith(v); v.play().catch(() => {}); v.focus()
    track('guide_video_play', { video_title: v.getAttribute('aria-label') })
  }))
})()
