# MicDrop Party Karaoke website

The marketing site for MicDrop Party Karaoke at https://micdroppartykaraoke.com, on Netlify.
Netlify publishes the `public/` folder as is (see `netlify.toml`). There is no build on Netlify.

## Change a page

1. Edit the words in `content/` (one Markdown file per page) or the home page in `templates/home.html`.
2. Run `node build.mjs` (Node 20 or later, no installs needed). It rewrites the pages in `public/`.
3. Run `node check.mjs`: links, canonicals, sitemap, robots.txt, schema, keywords and the naming rule.
4. Commit `content/`, `templates/` and `public/` together.

Every page file starts with a short header (title, description, H1, keyword, last updated).
A `## FAQ` section with `### Question` lines becomes the page's FAQ and its FAQ schema.

## Folders

- `content/`: page words, `site.json` (brand facts, nav, hero video links), `guides.json` (the 7 guide videos), `_llms-facts.md` (facts for llms.txt).
- `templates/`: the home page, the launch signup block (with the MailerLite slot) and the 404 page.
- `src/css`, `src/js`: the stylesheet and script. The build copies them to `public/` with a hashed name.
- `tools/make-assets.py`: rebuilds icons, the share image and posters from the app repo (`python tools/make-assets.py C:\micdropparty`).
- `public/`: the finished site. `player.html`, `join-app/` and `play/` are NOT generated: leave them alone.
  `play/` is the browser version, copied in by `scripts/publish-play.mjs` in the app repo.

## Do not break

- `/player.html` is framed by the iOS and Android apps (protocol v1) and by `/play/`. Only ever add
  to it, retest the iPhone app after any change, and never add
  X-Frame-Options or frame-ancestors headers that match it.
- `/join` and `/join/CODE` are published from the app repo: `npm run build:join`, then
  `node scripts/publish-join.mjs <this repo folder>`. The script writes into `public/join-app/`.
- `/support.html` and `/privacy.html` are in the store listings: they 301 to `/support` and `/privacy`.
