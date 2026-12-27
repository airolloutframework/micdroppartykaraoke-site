// Tests for the MicDrop Party Karaoke region function. Run: node --test tests/region.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import handler, { proSoldIn, regionFor, config } from '../netlify/functions/region.mjs'

const get = (q = '', ctx = {}) => handler(new Request('https://micdroppartykaraoke.com/api/region' + q), ctx)
const body = async r => (await r.json()).region

test('EU/EEA, UK, Switzerland and Canada ask first; others do not', () => {
  for (const c of ['DE', 'FR', 'IE', 'NO', 'IS', 'LI', 'GB', 'CH', 'CA', 'gb', 'JE']) assert.equal(regionFor(c), 'eea_uk_ca', c)
  for (const c of ['US', 'MX', 'AU', 'JP', 'BR', 'IN']) assert.equal(regionFor(c), 'other', c)
})

test('unknown or missing country is the safe default', () => {
  for (const c of [undefined, null, '', 'XXX', '1', 42]) assert.equal(regionFor(c), 'eea_uk_ca', String(c))
})

test('Pro Host is sold in the US only, and never where the country is unknown', async () => {
  for (const c of ['US', 'us', ' US ']) assert.equal(proSoldIn(c), true, c)
  for (const c of ['CA', 'GB', 'DE', 'AU', 'PR', 'GU', 'UM', 'USA', '', null, undefined, 1]) assert.equal(proSoldIn(c), false, String(c))
  const sold = async ctx => (await (await get('', ctx)).json()).pro_sold_here
  assert.equal(await sold({ geo: { country: { code: 'US' } } }), true)
  assert.equal(await sold({ geo: { country: { code: 'GB' } } }), false)
  assert.equal(await sold({}), false)
  const faked = await get('?simulate=other&country=US', { geo: { country: { code: 'DE' } }, deploy: { context: 'production' } })
  assert.equal((await faked.json()).pro_sold_here, false)
})

test('reads Netlify geo and never caches', async () => {
  const r = await get('', { geo: { country: { code: 'US' } }, deploy: { context: 'production' } })
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('cache-control'), 'no-store')
  assert.equal(r.headers.get('set-cookie'), null)
  assert.equal(await body(r), 'other')
  assert.equal(await body(await get('', {})), 'eea_uk_ca')
})

test('simulate works on previews only', async () => {
  const us = { geo: { country: { code: 'US' } } }
  assert.equal(await body(await get('?simulate=eea_uk_ca', { ...us, deploy: { context: 'deploy-preview' } })), 'eea_uk_ca')
  assert.equal(await body(await get('?simulate=eea_uk_ca', { ...us, deploy: { context: 'production' } })), 'other')
  assert.equal(await body(await get('?simulate=other', { geo: { country: { code: 'DE' } }, deploy: { context: 'production' } })), 'eea_uk_ca')
  assert.equal(await body(await get('?simulate=bogus', { ...us, deploy: { context: 'deploy-preview' } })), 'other')
})

test('GET only, at /api/region', async () => {
  const r = await handler(new Request('https://micdroppartykaraoke.com/api/region', { method: 'POST' }), {})
  assert.equal(r.status, 405)
  assert.equal(config.path, '/api/region')
})
