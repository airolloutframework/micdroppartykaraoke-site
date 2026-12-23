// MicDrop Party Karaoke: copy the Songbook (titles and artists only, never lyrics) out of the app repo.
//   node tools/sync-songs.mjs C:\micdropparty      then: node build.mjs
// Writes content/songs.json: [id, title, artist, genre index, party starter 0/1]. Only songs that can be
// sung straight away at /play/ are kept, so every "Sing it" link works.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const app = process.argv[2]
if (!app) throw new Error('Usage: node tools/sync-songs.mjs <app repo folder>')
const src = readFileSync(join(app, 'src/data/songCatalog.ts'), 'utf8')
const ids = JSON.parse(readFileSync(join(app, 'src/data/videoIds.json'), 'utf8'))
const genres = JSON.parse(src.match(/GENRES = (\[.*?\]) as const/)[1])
const rows = [...src.matchAll(/^\s+(\["[^\n]*\]),?\r?$/gm)].map(m => JSON.parse(m[1]))
const songs = rows.filter(r => ids[r[0]])
if (songs.length < 400) throw new Error(`Only ${songs.length} songs found: has the catalog format changed?`)
writeFileSync(new URL('../content/songs.json', import.meta.url), `{"genres":${JSON.stringify(genres)},"songs":[\n${songs.map(r => JSON.stringify(r)).join(',\n')}\n]}\n`)
console.log(`${songs.length} songs, ${songs.filter(r => r[4]).length} Party Starters (${rows.length - songs.length} without a video left out)`)
