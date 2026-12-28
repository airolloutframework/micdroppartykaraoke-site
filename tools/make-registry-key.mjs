// MicDrop Party Karaoke: make the key pair that proves to the official MCP Registry that this domain is ours.
//   node tools/make-registry-key.mjs
// The PRIVATE key goes into your user folder, outside every repo, and is never shown on screen. Only the PUBLIC key
// goes into content/site.json; node build.mjs then writes public/.well-known/mcp-registry-auth.
// It never replaces a key that exists. To start over, move the old key file away first.
import { generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = fileURLToPath(new URL('..', import.meta.url)), dir = join(homedir(), '.mcp-registry')
const file = join(dir, 'micdroppartykaraoke.com.key'), site = join(repo, 'content', 'site.json')
const rel = relative(repo, file)
if (!rel.startsWith('..') && !isAbsolute(rel)) throw new Error('The key folder is inside this repo. Stopping.')
if (existsSync(file)) throw new Error(`A key is already at ${file}. Nothing was changed.`)

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
// The last 32 bytes of each DER file are the key itself. mcp-publisher wants the private one as 64 hex characters.
mkdirSync(dir, { recursive: true, mode: 0o700 })
writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'der' }).subarray(-32).toString('hex'), { mode: 0o600, flag: 'wx' })
const pub = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64')
const json = readFileSync(site, 'utf8'), line = `  "mcpRegistryPublicKey": "${pub}",\n`
writeFileSync(site, /^ {2}"mcpRegistryPublicKey".*\n/m.test(json) ? json.replace(/^ {2}"mcpRegistryPublicKey".*\n/m, () => line) : json.replace(/^ {2}"indexnowKey".*\n/m, m => m + line))
console.log(`Private key saved to ${file} (keep it safe, never share it).\nPublic key written to content/site.json. Now run node build.mjs.`)
