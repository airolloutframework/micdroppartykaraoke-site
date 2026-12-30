# MicDrop Party Karaoke

MicDrop Party Karaoke is a karaoke songbook and party game you can play free in your browser or on iPhone and iPad, with Android coming soon.

## Links

- Website: https://micdroppartykaraoke.com
- Play in your browser: https://micdroppartykaraoke.com/play/
- iPhone and iPad app: https://apps.apple.com/app/id6843828438
- YouTube: https://www.youtube.com/@MicDropPartyKaraoke

## What it does

- **Songbook:** 500+ karaoke tracks in 10 genres, plus YouTube search for other songs. Videos play in YouTube's official player, so ads may play.
- **Up Next queue:** line up singers and songs so everyone gets a turn.
- **Stage mode:** the karaoke video full screen for the TV, with a walk-up banner for the next singer.
- **Karaoke Roulette:** a wheel picks the song, with no repeats.
- **MicDrop Showdown:** a multi-round karaoke contest that ends on a Champion podium.
- **Party Rooms:** guests join from their phone's browser with a 4-letter code or QR code, no app needed.
- **AI Judges:** three cartoon judges give 1 to 5 stars after a song. Browser version only, and just for fun.

## Price

Free, with an optional one-time $4.99 Pro Host unlock. It is not a subscription.

- **Free limits include** 2 three-round Showdowns a day, up to 4 guests in a Party Room, and one song for the AI Judges. Joining as a guest is always free.
- **Where Pro Host is sold:** inside the iPhone and iPad app, and in the browser version in the United States only for now.
- **Where it works:** for now, each purchase works where it was bought. A browser purchase does not unlock the phone app.

## For AI agents

- **MCP endpoint:** `https://micdroppartykaraoke.com/mcp` (Streamable HTTP, no sign-in)
- **MCP Registry name:** `com.micdroppartykaraoke/karaoke`

| Tool | What it does |
|---|---|
| `search_karaoke_songs` | Searches the songbook by title, artist or genre. Each result has a link that opens the song ready to sing. |
| `plan_karaoke_night` | Builds a set list and returns one link that opens the whole queue. |
| `get_party_guide` | Returns a short guide on karaoke at home, on a TV, parties, games, contests or a genre of songs. |
| `get_app_facts` | Returns what the app does, where it works, what is free, what Pro Host costs and how guests join. |
| `notify_me_at_launch` | Adds a person's email to the Android launch list, only with their consent. They get a welcome email. |

Facts for assistants: https://micdroppartykaraoke.com/llms.txt and the full text at https://micdroppartykaraoke.com/llms-full.txt

## Not a venue

MicDrop Party Karaoke is an app and website. It is not a karaoke venue or bar, and is not affiliated with other businesses or apps named Mic Drop.

## Support

support@micdroppartykaraoke.com

## Building the site

With Node 20 or later and no installs:

```
node build.mjs
node check.mjs
```

The first command writes the finished site into `public/`, the only folder that is published. The second checks it. More in [docs/maintaining.md](docs/maintaining.md).
