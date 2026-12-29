# Mood DJ · Legal notice and privacy

Mood DJ, a DJ and a hosted radio for YouTube Music · last updated: December 17, 2026. [Version française](CONFIDENTIALITE.md) (the French version prevails).

## 1. Publisher

Mood DJ is a free browser extension, published on a personal, non-commercial basis.

- Publisher and publication manager: Breizhad
- Contact: [biduletrash@yahoo.com](mailto:biduletrash@yahoo.com)
- Distribution: Chrome Web Store (Google). Source code: [github.com/Breizhad-29/Mood-DJ](https://github.com/Breizhad-29/Mood-DJ).
- Hosting: none. Mood DJ has no website and no server: it runs entirely in the browser where it is installed.

## 2. Independence and trademarks

Mood DJ is an independent project. It is not affiliated with, endorsed or sponsored by YouTube, Google, Anthropic, Last.fm, Discogs, Setlist.fm, Deezer, MusicBrainz, the Wikimedia Foundation or Open-Meteo.

YouTube and YouTube Music are trademarks of Google LLC. Claude is a trademark of Anthropic PBC. Other names belong to their respective owners. They are only used to name the services the extension works with.

## 3. Terms of use

- **What Mood DJ does.** It drives YouTube Music playback in your browser: it picks tracks to match the vibe and an energy curve, handles volume and fades, and has hosts talk between tracks. You remain bound by the [YouTube Terms of Service](https://www.youtube.com/t/terms). The extension does not get around ads, does not download music and reads no website other than YouTube Music.
- **API keys and costs.** Mood DJ works without any key (built-in catalog, computer voice). AI-written hosts need your own Claude or Gemini key. Paid services (Claude, a paid Gemini key) are billed to your account, under each service's terms. The options that use the most (song lyrics, upcoming concerts) are off at first. Mood DJ caps calls per hour (according to the AI power you choose, or the cap you set in Settings › API keys), but this cap does not replace a spending limit set in the service's console.
- **Accuracy.** Announcements, anecdotes and selections are written by an AI from public sources. They may contain mistakes. They stay away from artists' private lives, health, deaths and legal cases, and never quote song lyrics.
- **Dedications.** The messages you write are sent to the AI you chose (Claude or Gemini) to be worded, then read on air by a synthetic voice. Don't put sensitive information about yourself or others in them.
- **No warranty.** The extension is provided as is, with no warranty that it works: YouTube Music can change at any time. To the extent permitted by law, the publisher is not liable for damages related to its use, including API costs.

## 4. What Mood DJ changes in YouTube Music

Mood DJ adds a panel to the YouTube Music page and changes a few behaviors, so that a show runs without being cut. Everything is visible on screen, and everything goes back to normal when the show ends or when Mood DJ pauses itself.

- **During a show**: the Next button goes through Mood DJ; Previous, Repeat and Shuffle are greyed out (repeat is switched off, then restored at the end); an "End the show" button is added to the player bar; "Start radio", "Play next", "Add to queue" and "Shuffle play" are hidden in the "…" menus; the bar's Dislike skips the track and keeps it out of Mood DJ's selections; after the hosts speak, a small bubble above the bar offers to give your opinion for thirty seconds (can be turned off in Settings › General).
- **Panel**: on the side, it covers the "Up next" column of the player page; in full page, it takes up the page (the player bar stays visible).
- **When the page loads**: YouTube Music's autoplay is paused (can be changed in Settings › Playback and library). Mood DJ also checks, with a few requests to YouTube Music itself, that what it needs still works (the player, the bar, search, your likes if you use them, an artist page, lyrics if they are on); nothing is sent anywhere else.
- **On your YouTube Music account**, and only when you ask: Likes, Dislikes and the playlists you save.

## 5. Privacy (GDPR)

**In short:** Mood DJ has no server. It collects nothing for its publisher, shows no ads and contains no analytics. Your data stays in your browser. Only what each feature needs goes to the service concerned, and only if you use it. No data is sold, used for advertising, used to assess creditworthiness, or used for anything other than running Mood DJ.

### What is kept in your browser

Settings (including your first name and city if you enter them), vibes, show formats, hosts' personalities, relationship and memories, station universe, show history (with the tracks suggested by guests), a summary of what the hosts said on air (kept 30 days), the texts of their segments and your feedback on them for the on-air report (kept 7 days), liked or discarded tracks, blocklist, show schedule, styles and sub-styles you created, search and anecdote caches, debug log (the last 4,000 events), API keys and the status of each AI key (refused, out of credit or checked, with the date, and a fingerprint of the key to know whether it changed: never the key itself). Everything is stored in the extension's storage and sent to no one. Song lyrics read for the hosts are not saved: they are forgotten when the page closes. The log and the backup only leave the browser if you click to download them, and they contain no API keys. The log does contain your settings (including your first name, your city and the hosts' profiles): read it before sending it to anyone.

### What goes to other services

| Service | When | Data sent |
| --- | --- | --- |
| YouTube Music (Google) | Always: it is the page the extension runs on | Track and music video searches, playback, artist pages, Likes and Dislikes, playlists you save on your account; and, if "Song lyrics" is on, the request for the lyrics of the current and next tracks. |
| Claude (Anthropic), at api.anthropic.com | With your Claude key | Chosen vibe and the description you wrote, played and upcoming tracks (for the Automatic radio, also those of your shows over the last three weeks), artists and titles of your Likes (to sort them by style and energy), blocklisted artists, first names, personalities, relationship and memories of the hosts, station universe, a summary of what they already said on air, your first name if you entered it, city and weather, dedication text, anecdotes found, name and details of the styles and sub-styles you create; and, if "Song lyrics" is on, the start of the lyrics of the previous and next tracks. |
| Gemini (Google), at generativelanguage.googleapis.com | With your Gemini key | The text of the announcements to read, to make the voice. If Gemini writes the texts (your choice, or as a fallback for Claude): the same data as for Claude. If "Upcoming concerts" is on: the artist's name, the track title and the chosen country, for a Google search run by Gemini. Once a day, at startup, each key (Claude and Gemini) asks its service for its list of models: nothing else is sent, and it is not billed. |
| Open-Meteo | If the weather is on | The name of the chosen city, then its coordinates. |
| Wikipedia, Wikidata, MusicBrainz, Deezer | For anecdotes | Artist names and track titles. |
| Last.fm, Discogs, Setlist.fm | With the service's key | Artist names and track titles. |

Each service handles this data under its own privacy policy: [Google](https://policies.google.com/privacy), [Anthropic](https://www.anthropic.com/legal/privacy), [Wikimedia](https://foundation.wikimedia.org/wiki/Policy:Privacy_policy), [Last.fm](https://www.last.fm/legal/privacy), [Discogs](https://www.discogs.com/privacy). Everything goes over HTTPS. API keys are kept in your browser and sent only to the service they belong to.

### Retention and deletion

Data stays as long as the extension is installed. You can delete it at any time: Settings (history, log, Likes, blocklist, keys), or by uninstalling the extension, which removes everything.

### Your rights

The publisher holds no data about you. For data sent to a service, exercise your rights (access, rectification, erasure…) with that service. For a question about this page: [biduletrash@yahoo.com](mailto:biduletrash@yahoo.com). You can also contact the [CNIL](https://www.cnil.fr) (French data protection authority) or your local authority.

### Permissions requested from Chrome

- **Access to music.youtube.com**: show the panel and drive playback. Mood DJ runs on no other site.
- **Access to the services above** (api.anthropic.com, generativelanguage.googleapis.com, api.open-meteo.com and geocoding-api.open-meteo.com, *.wikipedia.org, www.wikidata.org and query.wikidata.org, musicbrainz.org, api.deezer.com, ws.audioscrobbler.com for Last.fm, api.discogs.com, api.setlist.fm): query them from the extension, for the features described above.
- **storage, unlimitedStorage**: keep your settings, history and caches in the browser.
- **alarms**: start scheduled shows on time.

### Changes

This page changes with the extension: the date at the top shows its last update.

## 6. AI-generated content

Mood DJ's hosts are not real people. Their texts are written by Claude (Anthropic) or Gemini (Google), as you choose. Their voices are synthetic: Gemini (Google), or the computer's voice. "Specialist" guests are fictional characters. Sound effects and jingles are made by the extension. The hosts never read or sing song lyrics: when they get them, it is only to understand what the track is about, and Mood DJ has a text rewritten if it copies any.

## 7. Sources and credits

- **Wikipedia**: article excerpts are used as material for anecdotes, reworded by the AI. Texts under the [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.en) license, by Wikipedia contributors.
- **Wikidata** and **MusicBrainz**: data under the CC0 license (public domain).
- **Last.fm**: audience, tags and similar artists, through the Last.fm API (AudioScrobbler).
- **Discogs**: releases and credits. Data provided by Discogs.
- **Setlist.fm**: concert history, through the Setlist.fm API (non-commercial use).
- **Google Search**: concert dates announced online, found by Gemini with Google's search tool. The Now playing tab shows the search suggestions provided by Google.
- **Deezer**: album information, through the Deezer API.
- **Open-Meteo**: weather data from [Open-Meteo.com](https://open-meteo.com), under the [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.en) license.
- **Song lyrics** (option): those shown by YouTube Music, with their source (LyricFind, Musixmatch…). They are neither displayed nor read on air.
- **Track catalog**: a list of artists, titles and years made for the extension. The music itself is streamed by YouTube Music, with rights handled by YouTube.

## 8. License of the extension

© 2026 Breizhad. All rights reserved. Mood DJ is free, for personal use: copying, modifying or distributing it is not allowed without the publisher's consent.
