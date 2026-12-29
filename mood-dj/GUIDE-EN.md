# Mood DJ — User guide

A DJ and a hosted radio for YouTube Music.

A Chrome extension that turns YouTube Music into your own radio station: moods, an energy curve, crossfades, an equalizer, and hosts who talk between the tracks.

Full changelog, in French: [LISEZMOI.txt](LISEZMOI.txt) · Legal notice, privacy, sources and credits: [legal.en.html](legal.en.html)

Up to date with version 2.79.0.

---

## 1. Installation and updating

### Install

1. Unzip the download. You get a `mood-dj` folder. Keep it somewhere permanent: Chrome uses it directly.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `mood-dj` folder.
4. Pin the extension (puzzle icon, then the pin) so the Mood DJ headphones icon is always at hand.
5. Open or reload [music.youtube.com](https://music.youtube.com).

### Update without losing anything (keys, settings, discoveries)

1. In `chrome://extensions`, open Mood DJ's **Details** and note the **Source** line: that is the folder Chrome uses.
2. Unzip the new version somewhere else, then copy the *contents* of the new `mood-dj` folder (`manifest.json`, `content.js`…) into that folder, replacing the files. Don't create a `mood-dj` folder inside `mood-dj`: Chrome would keep the old version.
3. Click Mood DJ's reload arrow in `chrome://extensions`, then reload the YouTube Music tab (F5).
4. Check that the Mood DJ card shows the new version number.

Good to know:

- Don't load the new folder *in addition to* the old one: two copies of Mood DJ would fight over playback. Mood DJ shows a warning if it detects this.
- If you remove the extension and load it again from another folder, you will have to paste your API keys again.
- After some updates, Chrome may ask you to allow new sites or permissions.

---

## 2. Getting started

### The panel and the remote

- A round white Mood DJ button (the smiling face with headphones) appears at the bottom right of YouTube Music: it opens the panel. During a show, the little face nods along.
- The extension icon in Chrome's toolbar opens the **remote**: the same playback controls from any tab, plus **Show panel** and **API keys**.
- The four-corner button at the top of the panel (next to the cross) switches to **Full page**: Mood DJ fills YouTube Music's content area, and its tabs spread out in columns. The same button takes you **Back to side panel**. Your choice is remembered.
- **Side panel and player page (2.62)**: when YouTube Music's player page is open (the big cover or video), the side panel widens to the left to cover its right column too (Up next, Lyrics, Related): YouTube Music's suggested tracks are hidden, Mood DJ's queue is the one that counts. It goes back to its usual width when the player page closes. Close the panel to see the lyrics.
- **Song / Video (2.62)**: the switch on YouTube Music's player page plays the same track as its music video (or back). Mood DJ follows it as the same track, at the same position, and uses the video's length for its fade-out. Before, it took the video for another track. Since 2.77.5, switching back and forth quickly no longer throws away the break that was ready.
- **One player on screen (2.61.1)**: YouTube Music's own player bar is the player, with the side panel and in full page. If you prefer Mood DJ's mini-player in full page: Settings › Playback and library › **Hide the YouTube Music player on full pages** (the mini-player then takes the bar's place). Until 2.61.0 the bar was hidden in full page by default; updating to 2.61.1 shows it again, once.
- The mini-player shows the track, time bar, previous / play-pause / next, the **End the show** flag, volume, **Like** (heart), **Dislike** (thumb down) and **Mix from this track** (the waves icon, left of the thumb). With the side panel, **Mix from this track** is at the top of the Vibe tab when no show is running.
- **During a show, YouTube Music's bar is guarded (2.61)**: Mood DJ adds its **End the show** flag right after ⏭. Previous, repeat and shuffle are greyed out and do nothing (also Shift+P, the previous media key, and the r and s keys); repeat is switched off when the show starts and restored at the end. The "…" menus lose **Start radio**, **Play next**, **Add to queue** and **Shuffle play**; the rest of the menu is unchanged. The bar's thumb down works like Mood DJ's. Everything goes back to normal when the show ends, or when Mood DJ pauses itself.

**First launch (2.72.0)**: a new installation opens on a three-question setup assistant instead of four pages of text: what you feel like hearing (the five ready-made vibes), whether you want hosts (one of the delivered teams, or just the music) with your first name and your city, and the free Gemini key, with the warning that a free key is a demo, held back on purpose. **Start** applies your answers and starts the show; **Skip** leaves the panel as it is; **I'd rather choose myself** opens the Vibe tab. **See the welcome again** (guide contents, Settings › General) brings it back.

**YouTube Music check (2.72.0)**: every time YouTube Music opens, Mood DJ checks what it needs there (the player, the bottom bar, track search, your likes if you use them, an artist page, lyrics if they are on), with a few requests to YouTube Music itself and nothing sent anywhere else. A problem seen again a minute later shows a banner at the top of the panel ("YouTube Music has changed", with what it affects), with **Report** (noted in the debug log) and **Later** (until the list of problems changes). The detail and **Check now** are in Settings › General.

**Built-in guide** (2.59): the **?** button at the top of the panel opens an illustrated guide: nine chapters, one per screen (Getting started, Vibe, Energy and length, Now playing, Hosts, Show, Sound, Automatic radio, Keys and backup). Each page draws the screen with numbered markers and what they do; **Try it** closes the guide on the right tab. Every tooltip has a **See in the guide** link. A four-step welcome shows once at first launch (once more after updating); its last step (2.66) says that with a free key Mood DJ is only a demo, held back on purpose so the key lasts, and how a paid key unlocks everything. Replay it from the guide's contents or Settings › General › About.

**Tooltips** (2.55): explanations no longer sit under every setting. A small **i** next to a setting's title shows them in a bubble when you hover it, reach it with Tab, or click it (a click keeps it open; Esc or a click elsewhere closes it). What changes during a show (what the AI understood, the programming, the host log, counters) and warnings stay on screen.

**Essentials or Show all** (2.71.0): at the top of the Vibe, Hosts and Show tabs, and of Settings › AI and keys, **Display** switches between **Essentials** and **Show all**. A new install starts in **Essentials**: each tab keeps its main settings and folds the rest into a card you open with a click (**Fine-tune** in the Vibe tab, **More settings** elsewhere). **Show all** shows every setting, as before; an existing install stays there. Nothing is lost either way: it only changes what is on screen.

- **Vibe** in Essentials: **What do you feel like hearing?** (the description), **Ready to play** (five ready-made vibes, Focus, Quiet morning, Night drive, Evening with friends, Party, plus your saved vibes and **+ Save mine**), eight styles and six moments (**+ 11 more** and **+ 9 more** show the rest; a chosen one always stays visible), energy, **Fine-tune** (automatic radio, track source, how well-known tracks are, videos, sub-styles, mood, era, energy curve, length, playback mode), and **The hosts** in short (on or off, who and how often, with shortcuts to their tabs).
- **Hosts** in Essentials: the team and its hosts on one line each (**Edit** opens their full sheets), the **Their voice and tone** card (voice, tone, voice sound), and **More settings** (manage the team, characters, the station's world and place, sound effects and singing, distance from the mic, radio language).
- **Show** in Essentials: the formula, when they talk (radio mode, frequency, breaks, recap), **Games**, the guests and sound branding; **More settings** holds the announcement rhythm, what they talk about (shares, lyrics, concerts), the hosts' picks, AI creations and the show schedule.
- **Settings › AI and keys** in Essentials: **To start: a free Gemini key** in three steps (open Google AI Studio, create a key, paste it in the extension's secure page), **To unlock everything (paid)** (Claude, paid Gemini), AI power, and the optional keys folded away.
- Without a key, an invitation (**Add a key**, **Later**) replaces the orange warnings; what needs a key or the Gemini voices shows a small padlock instead.

The panel has five tabs: **Vibe**, **Now playing**, **Hosts**, **Show** and **Settings**. **Hosts** holds the team on air, its hosts, their world, their voice and tone (2.71.0) and the radio language. Since 2.47, **Show** is a tab of its own (the show formula and everything it keeps: when the hosts speak, what they talk about, guests, sound branding, plus the show schedule), and **History** is a view of **Now playing** (a **Live / History** switch at the top). Settings has four sections: **Sound**, **API keys**, **Playback and library** and **General** (theme, interface language, log, backup, about) — the same menu in full page (on the left) and in the side panel (a row of pills at the top).

**Light or dark theme** (Settings › General › Appearance): **Automatic** follows your computer's theme; **Light** and **Dark** force one. Both use YouTube's colours (white or near-black backgrounds, grey controls, red for the main button, switches and sliders; the logo follows the text colour). The API keys page, the legal pages and the toolbar remote follow the same choice.

### Choosing a mood (Vibe tab)

- **Style**: tap one or several styles to mix them (tap again to remove). Each chosen style has its own row of sub-styles; you can light up several. A style with no sub-style selected is taken whole. **All styles** is also available. Since 2.69, **Asian pop** and **World music** stand apart: they only play when you choose them (or your description asks for them, "K-pop", "Japanese rock", "afrobeats"…); **All styles** leaves them out, and an Asian track never slips into a rock or pop show. A track counts as Asian when its title or artist is written in Korean, Japanese or Chinese, when the artist is one of the catalog's Asian artists, or when the AI recognises the artist (the classification now puts any artist from Japan, Korea, China, Taiwan or Hong Kong in Asian pop, whatever the genre; once, Mood DJ also asks the AI which artists of your already-classified likes are Asian, with only their names). Asian pop has an **Asian rock** sub-style (J-rock, K-rock). Tracks picked by the AI follow the same rule, and Mood DJ checks them. With several styles (2.67), Mood DJ doesn't switch style every track: it plays a few tracks of one style, then glides to another, with passages of varying length (usually 3 to 6 tracks) and preferably when the energy curve turns. Each style gets an equal share, whatever its size in the catalog; when the AI picks the tracks from your description, it tags each one with its style. The host may mention the glide in passing ("on to hip-hop") when an announcement falls there. Since 2.70, the glide goes to the closest style first (from hip-hop to soul rather than to rock; film music sits next to classical and electro only), and it also works with **All styles**, which used to change style at random almost every track: a few tracks of one style, then a close one, never film music between hip-hop and country. With All styles there are no equal shares: each style plays according to what the selection holds.
- **Moment**: Wake-up, Quiet morning, Focus, Work, Housework, Road trip, Workout, Meal, Happy hour, Evening party, Party, Stroll / walk, Relaxation, Meditation, Bedtime. Each moment has its own energy curve and typical length.
- **Mood** (optional): Joyful, Romantic, Melancholic, Nostalgic, Danceable, Motivating, Angry, Dreamy, Sensual, Epic, Sunny / summery, Comforting, Dark / mysterious, Quirky.
- **Era** (optional): tap several decades to mix them. **All** clears the choice. **Current** stays on its own: it pulls from YouTube Music's new-release playlists.
- **Energy**: shifts the whole curve up or down.

### Energy curve

- Grab the **Energy curve** anywhere and drag it up or down; the surrounding area follows smoothly. Slide sideways without letting go to redraw it.
- **Brush** (Fine, Medium, Wide) sets how wide the moving zone is: Fine for a detail, Wide for a big wave.
- **Moment curve** restores the original curve (choosing another moment does too).
- Time marks under the curve: small at the quarter hour, medium at the half hour, large at the hour.
- Track energy is an estimate, not a measurement of the sound.

### Playback mode and cycle length

- **Continuous**: Mood DJ keeps a few tracks ahead and follows your changes live. The **Cycle length** (15 min to 4 h, by quarter hours) sets how fast the energy moves: short cycle, quick changes; long cycle, gradual ones. **Auto** uses the length planned for the moment. You can change it before starting or from Now playing. The cycle length is not the length of the show: when it runs out, the curve starts over and the music goes on. A continuous show only ends when you end it (**End the show**, **Stop** or the **Timer**, in Now playing).
- **Fixed selection**: choose a length, or **Until a set time**. The energy curve spreads over the whole length. The length is a target: the selection ends a few minutes before or after, always at the end of a track. **Save as playlist** creates a private playlist in your library. During a show, the playlist is prepared on the side and the show goes on (2.77.9; before, the show stopped).

### Track source

- **All**: the built-in catalog (about 5,150 tracks) plus your discoveries.
- **My Likes**: your liked tracks, filtered by vibe and ordered by the energy curve. You can mix in tracks from close artists (1 for 1, 1 for 2 or 1 for 3); they are marked "discovery" in Up next, for you only.
- **Discovery**: none of your Likes or history; with an AI key, artists you don't already listen to. Since 2.77.8, how famous the tracks are depends on the slider below: on the two little-known steps, less obvious tracks, and B-sides and lesser-known albums when the description names artists (2.53).
- **Similar**: starts from artists that fit the vibe (first from your Likes), explores their "You might also like" on YouTube Music and picks their most-played tracks (no live versions or remixes). **Close artists** or **Further out** (similar artists of similar artists). A discovered artist plays at most twice an hour.
- My Likes and Discovery need you to be signed in to YouTube Music.
- **How well-known tracks are** (2.77.8): a five-step slider, just below the source: almost only little-known tracks, about 1 well-known track in 4, 1 in 2 (**Mix**, the default), 3 in 4, almost only well-known tracks. **Similar** picks its artists by their audience on YouTube Music (an artist counts as well known from about ten million listeners a month, a figure that also counts Shorts and fan videos; in a niche style, the most-played ones do). The AI follows the same setting for your description, the hosts' picks and the guests' tracks; a description that asks for rarities has the final say. It is a target, not an exact count, and the built-in catalog has mostly well-known tracks. During a show it applies right away, from the next unlocked tracks. The Automatic radio ignores it: its format decides.

### Music videos (2.63)

Vibe › **Music videos**, for every source (the Automatic radio too):

- **Don't mind** (default): Mood DJ plays the song version (the album sound). YouTube Music's Song / Video switch still lets you switch to the video.
- **Preferably**: when a track has an official music video, Mood DJ plays the video; otherwise the song version.
- **Only**: only tracks that have an official music video, played as videos. The selection is shorter: many old or rare tracks have no video, and they are skipped.
- Videos are looked up among YouTube Music's videos (official music videos and videos from the artist's official channel; fan uploads and covers are left out), and remembered for a week. Tracks found as videos are marked "video" in Up next, and the Now playing tab shows "Music videos preferred" or "Music videos only".
- During a show, the change applies at once: the unlocked part of Up next is rebuilt (like **Regenerate the rest**), no **Update vibe** needed. Dedications and tracks promised on air stay (2.77.9).
- Since 2.77.9, the choice is saved with a vibe and with a scheduled show. A vibe saved before keeps whatever the panel is set to.

### Describe your vibe in words

Type something like "rock for driving at night in the rain" in **What do you feel like hearing?** (called **Describe your vibe** until 2.70.8). The AI builds the selection. This needs a Claude or Gemini key. Since 2.55, a filled-in description also takes over from **My Likes** and **Similar**: the show follows what you wrote, a message says so at launch, and a small cross in the field clears it in one click (handy when an old description was left there). Only the Automatic radio ignores it: it has its own field, **Instructions for the radio** (2.56). During a show, **Enter** or the ✨ button in either field applies the change like **Update vibe** (2.56.1): the current track plays to the end and nothing is cut. Before, they started a new show. With no show on, they start one as before. Without an AI key, the description isn't used at all, not even by the hosts.

Since 2.53, **the description has the final say**. Whatever it specifies (artists, style, era, energy) overrides the panel settings; the settings only fill in what it doesn't say. "A quiet evening with friends" keeps your style and era; "ZZ Top and AC/DC special" sets aside a country style or a 2000s era chosen in the panel. The Actuel era no longer switches to new releases when a description is there.

- **Artists you name** ("ZZ Top and AC/DC special", "only Queen") get the whole show: no two-tracks-per-artist limit, no spacing between their tracks beyond never twice in a row, and the selection alternates between them. Your past skips don't hold them back. They also set the style and era (their whole career, unless the description says otherwise, like "80s ZZ Top"); the panel's moment and energy still apply.
- **To open it up**, say so: "ZZ Top, AC/DC and bands like them" — about half the tracks go to similar artists.
- **With Discovery**, the AI digs into their repertoire (B-sides and lesser-known albums on the two little-known steps of **How well-known tracks are**) instead of replacing them, and your Likes by those artists are no longer filtered out.
- **Their real tracks (2.72.0)**: for a show devoted to one to four artists (and no others), Mood DJ reads their 50 most-played tracks on their YouTube Music page and the AI must choose among them; a track the AI invents anyway is dropped (and logged), and if it finds nothing, Mood DJ fills in with those real tracks itself. A description asking for lesser-known songs ("deep cuts", "B-sides", "not the hits") removes each artist's ten most-played tracks from the list.
- **The hosts' picks** stay within those artists (or close to them, if you opened it up).
- **The blocklist** still comes first, even for an artist you name.
- **Steer with my settings (2.77.5)**: off by default, your description counts on its own, and the panel's settings (style, moment, energy, mood, era) are paused and greyed out; the pace and the tone follow what the AI reads in your words. Turn it on, and your settings are added to the description wherever it says nothing; a line below the switch shows what is added. It only appears once the field is filled. Before, the settings always went along: "Christmas songs for a cosy evening" came with the rock and country left over from the previous show.
- Under the field, a short memo recalls how it works; once the show has started, an **Understood** line shows what the AI read from your description (for example "ZZ Top + AC/DC · rock · all eras"), in the Vibe tab and in Now playing. The hosts get it too. If the AI misread, you'll see it right away.

### Automatic radio (2.48)

At the top of the Vibe tab, the **Automatic radio** switch hands all the programming to the hosts. Pick a format and start: with a Claude or Gemini key, the AI programmes the tracks **in order**, in blocks of about ten, like a real radio station, without using the built-in catalog. Each track is still looked up on YouTube Music before it plays; a track that cannot be found is skipped.

- **Twelve formats**: General, All-time hits, Rock, 60s–80s classics, 80s–2000s generation, Rap and R&B, Electro and dance, Jazz and soul, Classical, Chill, French chanson, Indie and discoveries. The format replaces the style, sub-style, mood, era and description; the **moment**, the **energy**, the energy curve and the length still apply.
- **Sub-formats** (2.49), under the format, like the sub-styles of a style: an era, a language or a colour of the format. Each format has four, the first being the default. **General** now starts on **Today** (mostly tracks from recent years, nothing before 2010); **All eras** keeps the older mix, from the 60s to today. Other examples: Rock › French rock, Rap and R&B › French rap, 60s–80s classics › 1970–1979, Classical › Baroque. The sub-format goes to the AI with the format, and to the hosts, so their whims know which era the radio starts from. It is saved with the vibe and shows in the radio's name when it isn't the default ("General-interest radio · All eras"). Changing it during a show goes through **Update vibe**. A General radio saved before 2.49 starts on Today.
- **Instructions for the radio** (2.56): a field of its own in the Automatic radio card, for what the format can't say: "tonight, only Breton bands", "ZZ Top and AC/DC special", "no rap", "talk about the sea". Like the description in a regular vibe, it has the final say: whatever it specifies (artists, style, era, what it rules out) overrides the format, the sub-format and the hosts' freedom, which fill in the rest. Artists it names are no longer limited to one per block and alternate; add "and bands like them" to open up to similar artists. With only named artists, there is no change of course; otherwise a whim stays within the instructions. The hosts know them too: a tone you ask for, all the time; a topic, now and then. What the AI understood shows under the field and in Now playing ("Understood: …"). It is a separate field so that an old description left in the regular vibe never hijacks the radio. It is saved with the vibe; changing it during a show goes through **Update vibe**, and the programming starts over from the tracks already announced. It needs a Claude or Gemini key.
- **The hosts own their picks**: each track comes with the reason for its place in the running order, and the hosts talk about it as their choice. The reason shows when you hover a track in Up next.
- **Hosts' freedom** (five steps, from **Strict format** to **Free rein**): now and then, a conversation makes a host want to change course ("right, after this one we're off to Jamaica"). They say so on air; the music follows two or three tracks later (tracks already announced stay), with a track that bridges the two worlds, stays on the new course for a few tracks, then comes back to the format. The higher the setting, the more often it happens and the longer they stay; at **Strict format** it never does. Now playing shows the turn ahead, and **Change now** brings it forward.
- A whim only comes out of a conversation (music talk or chit-chat), never while a guest is on, during a dedication or a game. It needs radio mode and AI-written scripts; without them the programming stays automatic, with no change of course.
- While a turn is under way (from the whim said on air to its last track), the hosts don't slip in picks of their own: they would land in the middle of it. Their picks come back right after.
- The AI is told what has played in your shows of the last three weeks, so it does not keep coming back to the same big hits.
- **Without an AI key**, or if the AI stops answering twice in a row, the built-in catalog takes over in the style of the format.
- An automatic radio can be saved in **My vibes** (format and freedom included), scheduled, and reused from History. Changing the format during a show goes through **Update vibe**; the freedom slider applies at once.
- Limits: the AI's knowledge stops at its training date, so there is no "current hits" format; classical works are harder to match on YouTube Music than songs.

### My vibes

- **Ready to play** (2.71.0): five ready-made vibes (style, moment, energy, mood) in one click; in Essentials, your saved vibes join them and **+ Save mine** saves the current settings.
- At the top of the Vibe tab, give your settings a name and save them (styles, moment, energy, curve, mood, eras, source, description, mode and length). Up to 40 vibes.
- Pick one from the drop-down menu to load it; the cross next to it deletes it. Saving under a name already used updates that vibe.
- A saved vibe also remembers the show formula on air when you saved it: loading the vibe brings it back (see Show formulas).

### Manage styles

Vibe › Style › **Manage styles**:

- Built-in styles can be removed (they disappear from the choices and their tracks never play, even with All styles) or put back.
- **+ Add a style**: give a name (and details if you like). The AI suggests 3 to 6 sub-styles, the closest sound branding and 60 to 120 real tracks (at most 4 per artist). You see a preview, then **Add this style**, **Start over** or **Undo**.
- An added style works like the others, can be extended (+60 tracks, no duplicates) or deleted. Tracks the AI may have invented simply aren't found on YouTube Music and are skipped.
- **+ Add a sub-style** (2.63, also under the Style chips): pick a style, built-in or added, give the sub-style a name (and details if you like) and 40 or 60 tracks. The AI finds real tracks of that sub-style precisely; you see a preview, then **Add this sub-style**. It joins the style's sub-styles in the Vibe tab, keeps its name as you wrote it (in English too), and its tracks stay in this browser (saved in the backup). **My added sub-styles**: **+ 40 tracks** (no duplicates), **Select it**, **Delete** (it is also removed from the vibe if it was picked). Deleting an added style deletes its sub-styles; a removed built-in style keeps them, unheard until you put it back.

### Mix from this track

Like what's playing? **Mix from this track** starts a new continuous selection from this artist and close artists, with the same style, sub-style and energy; your moment is kept. The message offers **Save** to keep it in My vibes. In the Vibe tab, an "In the spirit of…" line reminds you of the starting track; its cross goes back to the usual starting artists.

### Changing the vibe during a show

Touching the Vibe tab during a show doesn't change anything right away. A banner appears ("Vibe changed: before → after") with:

- **Update vibe**: after the tracks already announced;
- **From the next track**: without waiting;
- **Cancel changes**: the tab goes back to the show's vibe.

**Update vibe** works for any change, the source included (2.51): from the automatic radio to a vibe you build or back, to your likes (and their mix), similar artists (and their starting point), new releases or a description. It's the same show: the current track finishes, nothing stops, no new intro. The tracks already announced still play first and act as a buffer: time for the new source to get ready (the music keeps playing meanwhile, and Now playing says so) and for the hosts to announce the change, or bring it in gently. When it arrives, they recall it as a promise kept. If the new source can't be prepared (likes unreadable), the show keeps its own and your change stays pending. Only a fixed selection still offers **Restart selection**, since its list is ready in advance.

Once applied, a new vibe can still be undone (**Undo**, in the message and in Now playing) as long as it hasn't started; a previous source comes back exactly as it was. A change to the energy curve alone can be undone for 10 minutes. Requested or dedicated tracks are always kept. The hosts announce the change of mood.

During a show, the button at the bottom of the Vibe tab is called **New show** and is no longer the main one: it starts over, with its intro, and cuts the current track. Without a show, it's **Start continuous**.

### Now playing tab

- **Now playing**: the vibe, an info line when there is something to say (fade in…, stopping in…, planned end, ad), energy curve, cycle length and **Timer** (the volume fades over the last minute). Since 2.61 the current track, ⏭ and ⏸ are in the player at the bottom only (no more cover card, **Skip**, **Pause** or **Stop** buttons in the tab).
- **End the show** (since 2.55.3, in continuous mode as in a fixed selection; since 2.61 the flag right after ⏭ in the player at the bottom, and in the remote): the current track plays to the end, then the hosts give the end-of-show recap and the music stops. If the next track is already being announced (voice over the fade, or a crossfade under way), that track still plays and becomes the last, so the announcement isn't cut. A second click, or **Keep the show going** in the tab, puts the removed tracks back, ready-made announcements included. The **Timer** still fades out without a recap. **Stop Mood DJ** (remote only since 2.61) stops at once, with no recap, and lets YouTube Music carry on with its own queue. If the flag can't find its place in YouTube Music's bar, the **End the show** button comes back in the tab.
- When Mood DJ pauses itself (you started another track), a card offers **Resume** or **End**.
- **Up next**: the coming tracks. Remove one with its cross, or use **Regenerate the rest**. Locked tracks (already announced) show "· locked" and won't change.
- It also shows when the next host segment comes, and whether a guest is announced, in the studio or leaving.
- **Never again …**, in the message after a thumb down, adds the artist to the blocklist (it replaces the **Never play …** button of the old cover card).
- **Last segment (2.72.0)**: the hosts' lines with who said them, and **Your opinion?**: thumbs up or down, then an optional reason. Thumbs down: *Too long*, *Not funny*, *Off topic*, *Heard it before*, *Forced tone*; thumbs up: *Funny*, *Spot on*, *Just right*, *Good info*. Mood DJ takes it into account for the team on air: *Too long* makes their segments a notch shorter (10% each, three notches at most; *Just right* gives one back); *Forced tone* lowers the automatic tone a notch at that time of day for a week; *Off topic* rests that kind of topic for a week; *Not funny* rests that way of playing the dialogue for a week; *Heard it before* rests what it repeated, and its motifs, for two days. With the panel closed, the same question appears for thirty seconds in a small bubble above YouTube Music's player bar, once the hosts have finished (Settings › General › You, **Your opinion after their segments**, turns it off).
- **Report (2.72.0)**: the third view of Now playing, next to Live and History: the last show or the last seven days at a glance. **In short** first (what goes well, what catches), then the tone (posé, expressive, wild, intimate), the time, station name and weather (how many times, how far apart, together or not), **What comes back** (phrases heard in three segments or more, and everyday words), what was rewritten before going on air and computer-voice fallbacks, guests (share of the talk, notions explained), your feedback and what Mood DJ kept from it, and the AI used (texts, voices, other requests). **Copy the report** puts it in a message for sending. A phrase heard in four segments or more within two days rests for two days (everyday words like "allez" or "voilà" stay). Everything stays in the browser, seven days.
- **Dedications** column: see section 5.

---

## 3. Playback and sound

### Transitions (Settings › Sound)

- **Fade between tracks**, **Skip silences** and **Tempo**.
- The equalizer, car boost and smooth fades kick in when a selection starts (Chrome needs a click before it lets a page process sound).

### Tight segue (2.60)

Sound › **Tight segue** (on by default). When nobody talks between two tracks, YouTube Music needs about two seconds to load the next one: the log of 4 December measured up to 2 s of silence after the fade, then a 2.5 s rise from zero. Now the next track is requested before the end of the fade (the end of the outgoing track fades out in 0.4 s while it loads), then it comes up in under a second. When a host talks over the transition, or before an interlude, the fade runs to the end as before.

Until 2.59 there was a **True crossfade** with a second, embedded YouTube player. It is gone in 2.60: on Luc's computer it never worked (0 out of 33 tries in the log of 4 December: blocked by Chrome whenever the tab was hidden, sound refused or track not embeddable otherwise), and it left errors on Chrome's extensions page.

### Equalizer

- **Equalizer** with a **Setting based on the vibe** (it averages the chosen styles).
- **Car boost**: more bass and presence at medium volume.

### Sound branding (jingles and background beds)

Show tab › **Sound branding**:

- **Match the vibe** (default): twelve families, each with its jingle (the same 4-note signature, arranged in the style) and interlude bed: pop, rock, electro, hip-hop, chill / night, jazz, funk / disco, reggae, latino / tropical, Celtic, orchestral, acoustic. The family follows the current style and sub-style. At night, at bedtime and in meditation everything goes soft; dark, melancholic or epic moods switch to minor; energy speeds up the tempo and adds percussion.
- **Classic Mood DJ**: always the same jingle and bed, whatever the music.
- **Listen to the sound branding**: the jingle, then 9 s of bed.
- Voices, jingles and beds follow YouTube Music's volume (and mute).
- **Prepared in advance (2.60)**: the host's voice, with its sound (Radio FM…) and its distance from the mic, is processed before it goes on air, and the interlude bed is rendered once as a seamless loop (prepared during the previous track). Before, both were made live, sound by sound, during the voice: in the log of 4 December, interlude voices took 1.4 to 1.8 s longer than their length (gaps in the voice). If a voice still lags, the technical log now says where and by how much ("the sound fell behind"). Since 2.77.5, if there is no longer time to prepare an interlude before the end of the track (after a long pause, for instance), the music goes straight on and the interlude waits for the next track, instead of a silence.

---

## 4. Radio mode and hosts

Radio mode adds a host (or two) who talk between tracks. Most of it is in the **Show** tab and in the **Hosts** tab.

### Hosts and voices

- For each host: **First name**, **Voice gender**, **Style** and **Voice** (with **Test**). Optional: **Your first name** (only used to sign your dedications: the hosts speak to all listeners, never to one person) and **City for the weather** (weather from Open-Meteo, free).
- **Host duo**: two hosts who answer each other, tease and don't always agree, in full sentences that flow into one another; short reactions ("No!", "Wait…") open a line instead of standing alone, so the voices are not chopped into one-word exchanges. Needs the Gemini voices. **Test the duo** plays both.
- **Host styles**: Warm, Quirky, Late-night voice, Pro FM, General-interest radio, Sports commentator, TV presenter, Rock'n'roll, Learned music buff, Hyped morning show, Nostalgic storyteller, Deadpan, Zen. The style changes how the AI writes and, with Gemini, the voice's tone and default voice. With the computer voice, only the text changes.
- **What makes the hosts talk?**:
  - **Computer**: voices installed on your computer — free and instant, but more robotic, no duo. To add voices: Windows, Settings › Time & language › Speech; Mac, System Settings › Accessibility › Spoken Content › System voice.
  - **Gemini**: 30 natural Google voices, male or female, solo or duo. Since 2.68, each voice menu gives the voice's character and pitch (low, lower-middle, middle, high, from AI Studio's labels). If Gemini doesn't answer or your credits run out, the computer voice takes over: the radio never goes silent. Since 2.69.1, a Gemini voice request with no answer is cut after 45 s; after a timeout, Mood DJ stops waiting for Gemini for 5 minutes (the computer voice speaks straight away), then tries again; the intro always fits in its 60 s, with the computer voice if Gemini is too slow. Since 2.69.2, if **Flash TTS** doesn't answer within 22 s, Mood DJ switches to **Flash-Lite TTS** on its own for thirty minutes, redoes the same voice with it straight away, then tries Flash TTS again; the model chosen in Settings doesn't change. Since 2.77.6, when Google says Flash TTS is overloaded, Mood DJ tries it again after 4, 8, then 15 seconds, as long as there is time; if it still isn't back, Flash-Lite TTS stands in for that segment only. Flash-Lite TTS gets a short voice direction (accent, character, tone of the show), the same for every line of a host, because long directions make a voice drift; it plays emotions a little less. Since 2.69.3, dialogues (both hosts, or a host and a guest) always go through **Flash TTS**, in one request, even with Flash-Lite TTS chosen: in a dialogue, Flash-Lite TTS sometimes gives one host's lines the other host's voice. Flash TTS costs more than Flash-Lite TTS, so only dialogues use it; single-voice segments keep the model chosen in Settings. If Flash TTS fails (no answer, overloaded, daily limit), the dialogue is spoken line by line with Flash-Lite TTS, one voice per request, then put together, so the voices can't get mixed up. Google's limits count per model: a free key at its daily limit with Flash TTS still works with Flash-Lite TTS. Since 2.66, saving your first Gemini key no longer switches the voices by itself: each spoken segment is one more request, which is what drains a free key fastest. A message offers it instead, with a **Switch to the Gemini voices** button.

### Personality and memories

With a Claude or Gemini key, each host has a **Personality**: tastes, a quirk, a bit of their life and, in a duo, a role (the organised one and the improviser, the veteran and the newcomer…). It is drawn at random the first time; you can rewrite it freely, or click **New personality**.

- The AI uses it in small touches, never all at once.
- When a host reveals something new about themselves on air ("I saw them live in 1998, in the rain"), Mood DJ remembers it, and the hosts refer back to it in later shows, like an old running joke. Up to 100 memories are kept per host; the AI gets the 10 most recent plus a few older ones in rotation, and two near-identical memories are merged. **Show memories** lists them, most recent first, with a × button to forget a single one; **Forget memories** clears them all.
- In a duo, a topic left hanging at one interlude can come back at the next one.
- In **Economy** mode (see AI and keys › AI power), memories are neither recalled nor saved.

### Teams, relationship and voice direction

- **Team on air** (top of the Hosts tab): a drop-down menu chooses who is on air. **Mood DJ** is the house team, with no customisation: two hosts whose short profile is drawn at random. **Jeff & Laeti** is a ready-made team: a former camera operator and a former sound engineer, two friends from a film crew, with their relationship, their world, their voice direction and four characters from their story who drop by the mic (since 2.70.5: the author's novel, after the first stream of the interview; the profiles follow the novel's character bible). Below come **My teams**, the ones you saved. Choosing a team shows all its settings in the tab; each team keeps its hosts, relationship, world, characters, voices and memories, and you get them back by choosing it again. **Save as a new team** keeps the current state under a name of yours; **Reset** restores a ready-made team to its original state; **Delete this team** removes one of yours. **Undo** in the message restores the previous team. Outside this menu, nothing in the extension names the hosts of a ready-made team.
- **Duo relationship** (co-host card): the duo's "bible", sent to the AI with every dialogue: how they talk, who teases whom, who leads when, their running gags, what they must never do. Optional, for any duo. To have their running gags rotate (one per show) and their words never rested, write them on a line starting with "Running gags:" separated by semicolons, or as a list (one dash per gag) under that heading alone; "Inside jokes", "Private jokes" or "Blagues récurrentes" work too, in bold or after a dash. Each one's teasing goes on a line "Who teases:" (or "Qui taquine :"). An expression in quotes is recognised anywhere. Since 2.70.4 this works for every team, including the ones you create.
- **Voice direction (Gemini)**, for each host: a short note added to the voice style (e.g. "measured pace, a beat before the punchline").
- **The hosts' towns**: when you give your city (for the weather), Mood DJ asks the AI once for two real towns within about 50 km, one for each host. They mention it in passing ("back home in…"). The towns stay the same as long as you stay in the same country.
- The AI also knows whether you are in **Discovery** or **My likes** mode, so the right host can lead.

### Swapping, saving and loading hosts and universes

- **Swap the hosts** (top of the Hosts card, in a duo): the co-host becomes the main host and vice versa, with their names, genders, styles, profiles, stories, voices and memories. **Undo** in the message puts things back.
- **Their story** (each host): their personal lore — past, path, secrets. The AI alludes to it rarely and never gives a secret away.
- **Saved hosts** and **Saved worlds**: the hosts and universes you saved one by one before 2.44 are still listed in each host's card and in the universe card (**Load**, **Delete**). New saves are made per team.
- All of this is included in the backup.

### The hosts' picks

Show tab › **The hosts' picks**: a slider, **Share of tracks**, from Never to 30 % (default 15 %, about one track in seven).

- Now and then, a host picks a track themselves: a track they like, matching their personality, or a track brought in by the station's universe (the ongoing plot, a character, a legend).
- Since 2.71.1, the reason for a pick varies, drawn by Mood DJ when the pick is made: a track loved for years, one discovered lately, heard this morning (after 11 am), last night, late at night (in the morning), on repeat at the moment, stuck in their head, an old favourite rediscovered, tied to a small personal memory, made for this very moment, a guilty pleasure, or (in a duo) one defended in advance against the other's grumbling. Never one of the last five reasons. The hosts no longer say "my favourite" ("coup de cœur" in French) every time: the expression rests for 48 hours once said, and it is kept out of the on-air log and of AI-invented variants, so it doesn't come back that way.
- The track always fits your mood (style, energy), is checked on YouTube Music, respects your blocklist and is never one already played in the show, nor (since 2.77.4) heard in the last 24 hours. It is slotted in after the locked tracks and shows up in **Up next** marked "pick by …" — you can remove it.
- The hosts make the most of it: the host who chose it introduces it with their story, and after it the other one gives a verdict (since 2.77.4, no more teaser beforehand, and the verdict waits when the next segment already has its own topic).
- One extra AI call per pick. Not used in **Economy** mode, nor without an AI key.

### The station's universe

With a Claude or Gemini key, Hosts › **The station’s universe** gives the hosts a small world of their own: where the station broadcasts from (a top-floor studio with a lift that never works, a houseboat…), an object of the studio, characters you never hear (the grumbling sound engineer, the station manager who texts during the show, the studio cat), a station legend, the hosts' shared story and an ongoing plot.

- It is drawn at random the first time; rewrite it as you like, or click **New universe**.
- **The place** (2.70.6, under the universe): where they broadcast from, what you find there, how guests are welcomed. Optional. Whenever a guest or a character arrives, they welcome them there, differently each time (a coffee or a tea, the best seat, an object that catches the guest's eye, a quick tour, a joke about the place…), never twice the same way in a row, with one or two details only. Jeff & Laeti come with theirs: a heavy-duty motorhome full of trinkets from their travels; if you already had the team, it is filled in unless you wrote your own.
- **References to the universe**: a slider from Never to 60 % of breaks and conversations (default 15 %). From 50 %, references also come over track intros. Never twice in a row, and the music stays the main topic.
- What the hosts make up on air (a studio mishap, the plot moving on) is kept and stays consistent from show to show. **Forget events** clears it.
- Not used in **Economy** mode.

### Announcements

- **AI writes the announcements**: with a Claude or Gemini key, every announcement is written fresh (comeback on the last track, time, energy going up or down, trivia). Without a key, ready-made phrases are used.
- **How often the hosts speak**: **Every track**, **One track in three**, **Only when the vibe changes** or **When the AI chooses** (2.58).
- **When the AI chooses** (2.58): about every six tracks, the AI writes the rundown of the next transitions: for each one, talk or music only. It varies the rhythm like a real station (two or three tracks in a row, then a segment, a track, some chit-chat…). Safety net: never more than 4 tracks in a row without a voice. The intro, dedications, the hosts' picks, the answer to a game, a change of vibe and a guest's arrival or departure are still placed by Mood DJ. **AI's freedom** (saved with the show format): **Following my format** (it only chooses the moment; what they talk about follows "What they talk about", and the breaks follow "Interludes") or **Free rein** (it also chooses the form, a short announcement over the fade or an interlude, and the content: tracks, trivia, music talk, a game or chit-chat; its intention is passed on to the writing; the mix and the interlude slider are no longer used). One more small AI request every six tracks or so. If the rundown hasn't arrived, the hosts speak on one track in three in the meantime. Without an AI to write the scripts, this choice works like One track in three. Now playing shows the next segment the rundown plans.
- **Announcement timing**: **Over the fade** (default: the host starts talking over the end of the track, the music dips, and the next track rises when they finish) or **Over the next track's intro**.
- The time comes back every 25 to 30 minutes and the station name every 20 to 25 minutes, never both in the same break (except at the opening), each said in a different way each time (rounded time, "this is Mood DJ", mid-sentence…). The weather comes about once an hour (since 2.71.2), never with the station name: sometimes the weather right now, sometimes the rest of the day (this afternoon, this evening, tonight), tomorrow or the day after, depending on the time of day (no "tomorrow" after midnight). Since 2.77.0 it comes about every two hours, and never twice with the same information in the evening: a forecast already given is not repeated for twelve hours (when nothing is new, there is no weather). Settings › General, next to the city: **Weather on air** — Never, Rare (about every four hours) or Normal.
- Track names are said without technical tags ("Remastered", "Live", "Official Video"…).

### The intro

When you start a selection, the intro is fully prepared first ("The hosts are preparing the show…"). If a track is already playing, it carries on softly until the intro is ready. Then jingle, bed and voice follow without a gap; with the Gemini voices, the first track rises under the last seconds of the voice. **Play** or next during the preparation skips the intro.

### Interludes

**Interludes**: a slider, the share of tracks that get a real break before them, from Never to 50 % (default 25 %, about one track in four). With the 3-track cycle below, it becomes a single switch, **The feature as a real break**. A real break with jingle and background bed, a few sentences (time, weather, the previous track, a story), then the next track rises under the last seconds of the voice. Next during an interlude cuts the host and starts the announced track.

### Upcoming tracks lineup (the 3-track programme)

On by default. With **Every track**, a cycle:

1. **The lineup**, over the fade: the hosts present the track that starts and the next ones.
2. **The feature**, as an interlude: a longer story (the song, the band, a film, the style's culture). With **The feature as a real break** off, it's said over the fade, without a break.
3. **A short culture moment**, over the fade.

What the hosts actually say at each of these three moments follows the **What they talk about** mix (below): the lineup and the stories when their share comes up, a conversation otherwise.

With **One track in three**, the announcement presents the coming tracks and the others play without voice. If you skip a track from the lineup, the hosts skip it too. Announced tracks are locked, plus the one that opens the next lineup.

### Show formulas (2.47)

A formula is a way of running the show, kept under a name. The menu at the top of the **Show** tab lists the four ready-made ones, then yours:

- **Balanced** (the default for a new install): one track in three, a bit of everything (20 / 30 / 25 / 5 / 20).
- **Music culture**: every track, with the lineup and the feature spot, plenty of trivia, a specialist about every 45 minutes.
- **Bunch of friends**: every track, no lineup; they chat, tease each other, play, and pick their own tracks more often.
- **Subdued**: one track in three, no break, no guest, no studio sound effects; they introduce and let the music play.

A formula keeps how often they speak, the natural rhythm, the lineup, the interludes, the mix of what they talk about, the guest slider, the hosts' picks, the emotions, sound effects, singing, jingles, the background bed and the sound branding. Your first name, your city and the show schedule stay the same from one formula to the next; the team on air is a separate choice (Hosts tab).

- Everything you change in the Show tab is kept with the formula on air. Switch to another one and come back: you find it as you left it. A toast offers **Undo** for a few seconds.
- **Save as a new formula** keeps the current settings under a name of yours (up to 40). **Reset** (shown once a ready-made formula has been changed) restores its original settings; **Delete this formula** removes one of yours.
- The **Vibe** tab has a block called **The show**: radio mode, the team on air and the show formula, with a one-line summary — the three choices before you start.
- **A saved vibe remembers the formula** that was on air when you saved it (not the team). Loading the vibe brings the formula back; the message offers **Keep my formula** if you'd rather stay on yours. The same goes for **Reuse this vibe** in History, and for a scheduled show that uses one of your vibes.
- After the update, your existing show settings are kept as they were: under the ready-made formula they match, or under a formula named **My formula**.

### Natural rhythm

Show tab › **Natural rhythm** (on by default):

- **On**: segments don't fall exactly every N tracks; the next one is drawn at random around your setting, with the same average (for example, every 2 to 4 tracks for one track in three; the lineup presents 2 to 4 tracks).
- **Off**: segments always land at the same position.
- Never two segments back to back, never more than 4 tracks without one. Now playing always shows when the next segment comes and which tracks are locked.

### What they talk about

Show tab › **What they talk about**: five kinds of content share the hosts' segments, in percentages that always add up to 100 %. Move one slider and the others adjust, keeping their proportions. A line under the sliders says what that gives out of 20 segments.

- **Introducing the tracks**: they announce what's coming, the lineup when it opens and a simple intro elsewhere.
- **Trivia**: a true story about the artist or the track, taken from the fact sheets.
- **Music talk**: a conversation about the music (teasing, a disagreement, a riddle, a dare, a mark out of ten).
- **Games**: eleven games about the next track (true or false, guess the year, who sings?, three answers, odd one out, the duel, where are they from?, before fame, word for word, higher or lower, myth or fact), with bets and a running score.
- **Off-topic chit-chat**: studio life, an absurd debate, a "would you rather", a mini-game.

The ready-made mixes that sat above the sliders until 2.46 are now the show formulas (see below).

- A share at 0 % never goes on air. The intro, guests, dedications, game answers, host picks and vibe changes keep their own form whatever the mix.
- Without a reliable fact sheet on a track, there is no story and no game: their share goes to the other content, in the same proportions.
- Until 2.44 this was four separate settings (Trivia, Chit-chat and conversation, the Music or chit-chat slider, Games between the hosts) that drove the same draw and overlapped. When you update, they are converted once into the mix they actually produced on air.

### Trivia

- Segments, each with its little jingle: "The story behind the hit", "The culture minute", "Back to 1978", "It happened on 25 November" (at most twice per show), "The evening serial" (the style's culture told in episodes) and "True or false".
- Topics: why and for whom a song was written, samples and famous covers, studio stories, legendary instruments, origin of a name or cover, flops that became hits, a song's appearance in a film, series or video game, real links between two artists played back to back.
- The hosts remember anecdotes already told (per artist, track and style) for 3 months.
- **On-air log** (2.46): one line per segment, saying what was talked about, is kept for 30 days and carried from one show to the next. Before each script the hosts are reminded of everything said in the current show, and of what past shows said about the same artist, track, style, kind of conversation or segment. You can read it in History (open a show: **What was said**), forget one show's lines, or clear it all with **Clear the on-air log**. It is included in the backup.
- Three rules are kept by Mood DJ itself: an "on this day" fact is never offered twice; a story about the same artist does not come back within 45 minutes (15 when the show revolves around that artist), another kind of content takes its place; and a segment's name opens the segment only about one time in three.
- **Check after writing**: each script is compared, on your computer, with the previous ones (same first words, a phrase repeated word for word, or the same content). When it is too close and there is time before going on air, one rewrite is requested; otherwise the first version airs. Since 2.78.0 the opening of a show goes through the same check, against the openings of the last shows (until then it was the only text never checked).
- **First words** (2.78.0): small words that open a line ("Well,", "Wait,", "Come on,"…) rest once heard in the last four segments; Mood DJ cuts them from the script if they come back, with no extra AI request.
- **Arrivals and jokes** (2.78.1): a show that opens with a host walking up to the mic late happens once a week at most; lines such as "let me sit down", "you're right on time to…" or "I'm off" rest for several days once heard; and a running gag is asked for in new words, without the sample line written in the profile.
- Names: a well-known artist goes by the name everyone uses, the track's artist is given once as written, and the people around them (producer, manager, label boss, session players) are referred to by their role, without their name. The record label can be named. About one story in five may name one such person, when they are the heart of the story.
- They stick to the facts in their sources and never talk about private life, health, deaths or legal affairs. When nothing is found, they tell a music-culture story instead.
- Small nods: your weather city when a source mentions it; the station's own rotation ("fourth time on air this month"), at most once every 30 minutes. The hosts never mention your likes, your tastes or how a track was picked.

### Segments, flashbacks and ways of saying things (2.77.0)

- **Segments**: "Did you know?", "Trade talk" (a music-business word explained), "The number", "The pitch" (the next track told as a film pitch), "Flashback", "It happened on…", "For or against" and "Quick top 3". All on by default; each can be turned off in the Show tab, under the games (Essential view: in the games card). None costs an extra AI call.
- **Flashbacks**: now and then (at most twice per show, never within 45 minutes), in a conversation or chit-chat, the hosts come back to a real moment from another show of the same team, at least six hours old, with when it happened ("last night", "Tuesday evening", "last week"): first what involved the artist now playing, then a moment you liked (👍), a game or a guest. The AI gets only what was really said, and the same memory does not come back for fifteen days.
- **Ways of saying things**: about a hundred ways to open the show, start a segment, introduce the next track, give the weather and say goodbye to a guest are drawn by Mood DJ, never the same one for three days (three weeks for the ways to open a show, since 2.78.0). They are given as an idea, never as a ready-made sentence: the AI used to copy the examples word for word. The AI is also told how the last shows opened and which openings and endings were heard in the last three days, so they are not reused.
- **Longer memory**: a phrase heard three times in four days rests for five days; an object of the station's place used as a motif rests for three days; an artist from the Similar artists source comes once per hour at most, and an artist heard less than fifteen tracks ago weighs more against being played again.

### Theme families (2.52)

Show tab › **AI creations** (called **Theme families** before 2.57). Until 2.51, Mood DJ stopped the hosts from repeating a sentence or drawing the same imposed topic twice, but it compared labels: "tea or coffee", "the studio kettle" and a running gag about coffee were different topics to it, and the same conversation to your ear. The station's world and the hosts' memories, sent with almost every segment, brought the same subjects back too.

- Every topic, every element of the station's world, every detail of the profiles and every segment that goes on air now belongs to one or two of 40 **theme families** (hot drinks, studio gear, travel, family, big sporting events, singing…; 39 until 2.77.2).
- A family that has just been on air **rests for an hour**, and for the whole show for the station's characters, its ongoing plot, its legends, and feet and shoes (2.77.3). While it rests, no topic, case value, world element, profile detail or running gag from that family is drawn, and the AI is told not to go there, even in a roundabout way.
- On its hidden **log line**, the AI says which families it talked about. If it slipped back into a resting family on its own and there is time before going on air, one rewrite is requested.
- **Feet and shoes** (2.77.3): Luc noticed the hosts talked a lot about feet — one text in seven from December 14 to 16, mostly a running gag the AI made up (the deadpan host doesn't move, but his foot keeps the beat under the desk), and the feet it lends everyone to react to a song it can't hear. This family (feet, toes, socks, shoes, boots, slippers…) rests for the whole show once heard, and Mood DJ spots it in the text itself, not only when the AI names it on its log line. Phrases where a foot isn't a foot don't count (*au pied de la lettre*, *lever le pied*, *à pied*, *c'est le pied*, *casser les pieds*, a mic stand, an Achilles heel…), nor the words of the title and artist ("Boot Scootin' Boogie"). While it rests, no topic, profile detail, memory or flashback that mentions it is drawn. The four music topics about feet were replaced ("the way they tap their foot off the beat" became "their habit of predicting the next song, always wrong"; "who tapped their foot", "who recognised it first"; the challenge "don't tap your foot", "guess the release year within two years"; "the effect announced on shoulders and feet", "the effect announced on the evening"). Log: "famille repérée dans le texte".
- **The station's world, one element at a time**: Mood DJ picks a single element of the world (a character, the plot, a legend…), not used yet in the show; the rest is only there for consistency. The plot moves forward at most once per show. Since 2.77.5, the characters named in a show's opening rest for four days: Mood DJ no longer draws them, and the hosts are told to leave them out (unless they are the guest, or in a dedication).
- **Memories** are sent for consistency only; one comes back only when the profile dosage offers it.
- New topics: family, shopping, little everyday stories, travel, outings and cultural encounters, big sporting events, hobbies (97 topics). Sporting events are always the hosts' own memories and habits, never a score or a result of the day, which the AI doesn't know.
- **Free rein**: about one segment in ten has no imposed topic; the AI makes one up. Sometimes a case is left to it too (a destination, a loved one, a hobby…). **New themes from the AI**: *Never* (nothing it invents is kept), *To approve* (default: topics and values are kept, a new family waits for your approval in the card) or *Free* (everything is kept). At most one new family per show and 20 in all; a family already covered by an existing one, or one you removed, is never created.
- **Motifs** (2.52.1): on the same hidden log line, the AI names the concrete things it used that could come back — an object, a character, a nickname, a gag ("the van's clock", "the imaginary referee"). A motif that has been on air is used up for the rest of the show: the AI gets the list, no topic, world element, memory, twist or pending thread that mentions it is sent, and Mood DJ checks the words itself — if the motif comes back, one rewrite is requested. Since 2.69, it also rests for the whole next show (a gag never comes back two shows in a row), then may return, once per show; since 2.78.0, a motif heard in two shows of the same week rests for three days, and a running gag or a profile detail for four days; the AI also names noises and studio incidents, images and turns of phrase of its own (and since 2.77.3, a gesture or physical reaction it lends someone during a song), and resting motifs come first in the list of overused words sent to the AI. The host styles no longer give example words the AI used to copy (Rock'n'roll listed "riff, larsen, drums"). History shows each segment's motifs.
- Twin topics: a topic or half of a "would you rather" too close to one already drawn in the show doesn't come out. An ending where nobody wins is used once per show, and an automatic-radio swerve is brought in a different way each time (no more "promise kept").
- In the card: what is resting right now, how often each family went on air in the last 30 days, its topics. A family created by the AI can be accepted, renamed, merged into another or removed (each can be undone). In History, **What was said** shows the themes of each segment.
- **The way of playing** (2.57): the AI can also invent a **dialogue dynamic** (how they play it: close, teasing, bad faith…), a **topic variant** (the small detail that changes a topic: "it happened today") or a **way back to the music**. About one occasion in twelve is left to it, at most one of each kind per show. It writes it on a hidden line, and Mood DJ adds it to the list under the same setting, now called **New AI creations**: *Never*, *To approve* (default: it waits for your approval in the card before it can come back) or *Free*. A copy of an existing entry, a motif already used up in the show, or a text that is too long is not kept; neither is one you removed. At most 20 dynamics, 30 variants and 20 ways back in all. In the card, **Show the way of playing** lists them, each to accept, edit or remove.

### Conversations

The **Music talk**, **Games** and **Off-topic chit-chat** shares of the mix are conversations between the hosts. The **Test** button next to Off-topic chit-chat plays one right away, whatever its share.

- A conversation is always played by both hosts when the show has a duo, even over the fade, in three to five lines. When a lineup opens, it serves as the hook, then one of them reminds you of all the tracks coming up, each with its artist, and launches the first. The way back to the music is drawn from twelve possibilities, so it is not always the same word.
- **Music talk**, 15 kinds of conversation: teasing, a disagreement, a guessing game, a link between two tracks, a joke, a hot take on the track just played, a word to the listeners, a callback, plus the track's "instructions for use", a dare, a musical confession, what happened in the studio during the last track, a teaser, a verdict (marks out of ten) and a personal question. 242 topics, about how a track feels and how you listen to it rather than its technique: the AI cannot hear the track. Stories come in as often as the **Trivia** setting says, and the true-or-false game is one more kind (see below).
- **Off-topic chit-chat**, 6 formats and 260 topics: small talk (daily life, the studio, themselves, absurd debates, films and games), "would you rather", a quick mini-game, a mock segment (the studio horoscope, the pointless tip of the day), news from the station (built on its universe) and a word to the listeners. Never the same format twice in a row, no topic back before a hundred others.
- Topics also vary by themselves: 26 of them have a blank filled at random each time, half of the "would you rather" dilemmas are assembled from two random halves, and one time in two a topic gets a twist ("told by the one who wasn't there", "it has become an affair of state in the studio"). A topic that comes back is never quite the same.
- Mood DJ also keeps count of what the hosts have already said: at most one catchphrase per segment and never two segments in a row, at most one personal detail, one running gag per show. Each host has a mood of the day, and each dialogue gets its own dynamic (in tune, teasing, bad faith, in a hurry, sincere…).
- Since 2.74.2 the "Tics" (catchphrases) part of a host sheet is no longer sent to the AI: Mood DJ tells it, segment by segment, which catchphrase is allowed (often none) and how the sheet says it is used. A catchphrase that comes back anyway at the start of a sentence ("Oki-doki, here we go.") is cut by Mood DJ itself, without asking the AI again. The short form of a two-sentence catchphrase counts too. In the Jeff & Laeti team, "Oki-doki" is now rare and means yes to an idea, and one of Laeti's catchphrases that was no longer in the novel is gone (sheets you have not edited are updated on their own).
- Now and then one host cuts the other off, for a reason (they know the answer, they protest); since 2.74.0 about one segment in six. The voices do not overlap yet.
- **More natural conversations (2.74.0)**, from Luc's log of 14 December:
  - **One starting point per segment.** Mood DJ draws a topic, a twist, a dynamic, a catchphrase, a personal detail and a cut-in; now at most two of these extras go with the topic (one if the AI-chosen rundown has its own idea, one less with the running gag), and the twist and the dynamic are offered, not imposed. The rundown's idea comes first; a drawn topic only joins in if it fits. The debug log says "intervention allégée" with what was left out.
  - **Who knows what.** When a segment tells the story of a track, only one host knows it (the one who picked the track, otherwise each in turn); the other discovers it, asks real questions and reacts, and never adds a fact. Sometimes the other knows the song but not its story; rarely, for a classic (before 2001), both know it but one has a wrong version the other corrects.
  - **A real starting point.** A pure conversation starts from something real and recent (the track just heard, something said earlier, the time, the place), not from an invented studio incident. "Would you rather", the mini-game and the mock segment come once per show at most.
  - **Promises kept.** When a host promises something for later (a verdict, a story), the AI notes it on a hidden line; the next two segments are reminded of it, and a promise kept is crossed off.
  - **Not a punchline every time.** One segment in two ends simply, with no joke. Crutches rest for two days once said ("ça tombe bien", "c'est parti", "restez avec nous", "pour ceux qui nous écoutent", "je le dis sans trembler"…), and the AI is told which ones are resting.
  - **Spoken, not written.** Now and then a sentence restarts or trails off, no neat maxims, and numbers as people say them ("in '77", "nearly six minutes"). A host names the other at most once per segment.
  - **A host's pick** gets their previous reasons, so the next one doesn't reuse the same image.
  - **The voice.** In the middle of a two-host conversation, each line is voiced as a chat across the table, not as an announcement; the presenter tone stays for the line that introduces the track and for the opening of the show.
- **Conversations that hold together (2.77.4)**, from Luc's log of 17 December ("a host talked about something we know nothing about, then jumped to another topic"): an interlude used to get 3.7 instructions on top of its topic on average, up to 6, and the AI ticked them all.
  - **One thread.** A fixed rule: one topic from start to finish, each line answers or extends the one before; whatever is asked on top (a profile detail, a world element, a dynamic, a twist) slips into that thread or is left out. Time, weather and the station name are still said, near the end. A story that starts gets to its punchline before the track is launched.
  - **One topic at a time.** The way back to the music drawn by Mood DJ and the world element to place now count in the cap of two extras (one over the start of a track). A segment that already has its own topic (an imposed or AI-chosen topic, a game, a segment, a flashback, a guest or character at the mic, a dedication, a change of mood) gets neither the verdict on a host's pick (it waits for the next segment), nor the pending promises (except one naming the next track), nor the thread left hanging. Log: "un sujet à la fois : en attente".
  - **The listener doesn't know your backstage.** Neither the profiles, nor the station's world, nor the hosts' private jokes: a character, an object of the place, an ongoing affair or a running joke is explained in the sentence itself (who, what, in a few words), or not mentioned.
  - **No more ways back that cut.** Four ways back to the music that cut the conversation off before its punchline are gone ("one cuts it short with a word", "without any transition, cutting the conversation off", "while the other hasn't quite finished", "the time is running… without finishing the thought"): twenty remain.
  - **No more hints at a pick coming later.** The half-sentence hint at a host's pick still to come, without naming it, is gone: the listener couldn't make sense of it ("me, later, I'm staying away from highways"). The pick is told when it plays.
  - **The credited performers.** A track is sung by the artists credited for it, nobody else: a song named after an artist doesn't make them sing ("Springsteen" by Eric Church is not a duet).
- **No track twice in 24 hours (2.77.4).** A track heard in the last 24 hours, in any show and from any source, doesn't come back: Working on the Highway had played at 4:30 pm and came back at 7:20 pm as the other host's pick; Malt Liquor at 4:41 pm and again to open the 6:30 pm show. Mood DJ goes by the dated plays it keeps (also under another name: "(2001 Remaster)", "& The Strangers"); the hosts and guests are told which tracks to avoid, and a pick heard anyway is set aside ("choix de … écarté : déjà entendu dans les dernières 24 heures"). Not for a show devoted to a few artists; your dedications and requests always play. If nothing else is left, a heard track comes back rather than silence ("titre déjà entendu dans les 24 h, repris faute d'autre"). Since 2.78.1, a track is noted as soon as it starts, not when it ends: reloading or closing the page in the middle of a track no longer makes Mood DJ forget it.
- **No song twice in a show (2.77.5)**, even by another artist: Run Rudolph Run had played by Miranda Lambert, then by Keith Urban. Not for classical and film music (one name, different works), nor when your description asks for several versions of a song; your dedications and requests always play. If nothing else is left, the song comes back rather than silence.
- **The date and the big holidays (2.77.5).** The hosts know what day it is, and Christmas, New Year's Eve, Valentine's Day, Easter, Halloween… (and France's public holidays when the station is there). The opening mentions it; after that, only if it comes naturally.
- When conversations take 90 % of the mix or more, the whole show takes the tone of two friends at the mic. With a single host, conversations become asides to the listeners.

### Host emotions

Since 2.71.0, the tone and the voice sound are in the Hosts tab, in the **Their voice and tone** card, next to the voice itself; **You** (first name, weather city) is in Settings › General. Before, the **Sound branding and listening** card of the Show tab held **Tone** (emotions, sound effects, singing), **Voice** (voice sound, distance from the mic), **Jingles and background music**, **You** and **Try it** (listen to an announcement, an interlude). No setting has changed.

Hosts tab › Their voice and tone › **Host emotions** (with the Gemini voices), with a **Test** button:

- **Settled** (2.71.0, replacing **Subdued** in the menu; a Subdued setting becomes Settled), **Intimate** (close to the mic, soft and tender, short sentences, silences, no sound effects), **Expressive** (real laughs, surprise, emotion), **Wild** (a very lively studio: real giggle fits, exclamations, excitement, when the moment calls for it; since 2.70.1 there are no quotas any more, and the emotions follow what is said).
- The tone cues written for the synthetic voice describe the voice only (tone, laugh, breath, pace, volume); since 2.70.1, a cue describing a gesture or an object ("arms wide", "chewing gum") is dropped.
- **Auto** (default for a new install) picks the level for each segment: Intimate for bedtime, meditation, a soft track at night, a romantic mood; Settled for work, morning, focus and relaxing (since 2.70.1; Subdued until 2.70.7), and melancholic, nostalgic, dark, dreamy or comforting moods; Wild for parties and workouts, and since 2.70.1 only on a high-energy track (4 or 5), never in a calm moment. One notch up for a won true-or-false, a guest's arrival or a change of mood. Zen and Late-night voice never get carried away; Hyped morning show, Sports commentator, Rock'n'roll and TV presenter never go Settled.
- **Settled** (2.70.8 as the calm level of Auto; a fixed choice since 2.71.0). Calm but lively, at a normal conversational volume, with intonation and a smile in the voice; a tone cue per line when the tone really changes (warm, amused, curious, gently teasing, deadpan…), up to three small laughs or breaths, no studio sound effects. Never dull, monotone or whispered. Before 2.70.8 the calm level was Subdued, with no tone cue and no voice direction, and the delivery came out flat. In every level but Intimate, a guest or a character speaks at a normal volume and never starts by whispering.
- Since 2.70.2, the tone also follows the tracks, not only the moment: between two tracks it starts in the mood of the track that just ended and moves toward the next one; over the start of a track (or for the intro), it follows that track. Never excited after a soft track, never dull after a joyful one. The music sets how they speak, not whether they joke (2.70.3): after a soft track they keep a calm voice, but their banter, teasing and running gags stay, with smiles and small laughs; two soft tracks in a row no longer drop to Subdued. The words of their own running jokes (the running gags and teasing ammunition in the duo's sheet, their catchphrases) are never rested from one show to the next. The mood comes from the track's energy and its known moods (joyful, danceable, melancholic, romantic, nostalgic: built-in catalogue, sorted likes, and now the tracks suggested by the AI and the hosts' picks); when a track's mood is unknown, the AI writing the segment relies on what it knows of the track, with no extra AI call.
- The level used is shown under the setting ("Last segment"). The synthetic voice interprets it, so the result can vary.

### Studio sound effects and singing

- **Studio sound effects**: applause, cheers, ba-dum-tss after a joke, a drumroll before a true-or-false answer, a buzzer for a lost bet, a small fanfare for a won one. Generated by the extension, no files. **Listen to the sound effects** to hear them.
- **Singing (experimental)** (off by default): a host may hum, sing the station name to a jingle tune, or sing off-key for fun. Never the lyrics of a real song. **Test singing** forces it once; it needs an AI key for the texts, the Gemini voices and Expressive or Wild emotions.

### Voice sound and distance from the mic (2.54)

In the same place as the emotions, with the Gemini voices. The processing is done by your browser, with no AI call.

- **Voice sound**: **Natural** (exactly as Gemini renders it), **Radio** (default, the light processing from before: low end trimmed, a little warmth and presence, gentle compression), **FM radio** (the texture of a big station: voice pushed forward, proximity bass, presence, sparkle, tight compression, light saturation), **Transistor** (an old set: narrow mids, saturation, a little hiss).
- **Distance from the mic**: **Varies** (default) or **Always in place**. With Varies:
  - since 2.55.2, Mood DJ decides **before the text is written** who moves: a host walking up to the mic while talking, a remark thrown from the other end of the studio, a host walking away on the last line, or a guest arriving or leaving while talking (about one time in two). The AI is told who and how, and writes for it (short lines called from afar, "I'm coming, I'm coming… there", the other host reacting: "Come back to the mic, we can barely hear you!"). At most one such line per segment, never twice within 20 minutes, never in the Subdued tone; outside a plan, the AI may only put a line close to the mic for a confidence. The Gemini voice gets the position in sound-engineering terms (close-miked, intimate and dry; distant, far-field, roomy and wet; off-axis, muffled…), and how well it plays it can vary;
  - **line by line** (2.55.2): in a dialogue with such a line, the voice is requested in pieces (what comes before, the line, what follows), at the same time, then joined with a short silence; the browser sets each piece's distance, so only that host moves, and an arrival glides in during its line. If a piece fails, the whole segment is requested in one go, as before. It costs one or two extra Gemini voice requests for those segments only;
  - the browser places the whole segment: closer to the mic at night (10 pm to 6 am), at bedtime, in relaxation or meditation, or in the Intimate tone; when a single host's segment arrives or leaves, its start or end glides.
  - **Guests (2.77.5)**: a guest, a character or a quick drop-in is always heard walking up to the mic when they arrive, and moving away when they leave (before, one time out of two, so some sounded already seated while the text had them climbing in).
- **How far** (with Varies): **A little** (two metres, across the desk), **Back of the studio** (default, five metres), **Corridor** (door open, about ten metres). It sets both what the Gemini voice is told and the browser's processing: less low end and treble, the air cutting the highs, and a lower level applied after the compression (otherwise the compression brings a far voice back up). The room stays discreet, since the Gemini voice makes its own.
- **Hear this sound** plays one line from the host; **Hear the distances** plays close, in place, from a distance, walking up, then walking away (five Gemini voices).
- The debug log shows the sound and position of each segment (playVoice line, and "mic …" in the segment's info).

### Guest specialist

From time to time, a specialist of the style playing drops by (rock specialist, jazz critic, DJ, musicologist, film critic for soundtracks…).

- The host announces them, welcomes them with a jingle; the guest stays 25 to 35 minutes (2.79.0; fifteen to twenty before), talks with one host, then with the other, then leaves. Neither host leaves the studio any more: the one who isn't talking to the guest simply lets them speak. The guest leaves at least five minutes before the end of the show, and nobody comes in during the last twenty-five minutes. Since 2.73.0 the host always introduces the tracks, never the guest; since 2.79.0 every text is checked before it is voiced: if the AI still has a guest introduce the next track, that sentence is taken out and the host introduces it.
- **Small talk first, stories after the music** (2.79.0): when a guest or a character arrives, it is only small talk (the trip, the weather, their day), never a lecture. Then a run of three tracks plays (two for a short visit), without the guest; the hosts only speak if they have to (a dedication, one of their picks, a game's answer, a change of mood), or as usual with **Every track** or the lineup. After that, the guest tells a true story about one or two of the tracks that have just played, taken from their fact sheets. A team character is no music expert: they bring the track up, and the host tells the story. A specialist goes on like that until they leave: two or three tracks, then they talk (a story one time, an idea from their field the next, or when none of the tracks has a fact sheet).
- **Hands off the desk** (2.79.0): only the hosts touch the studio gear. A guest never works the desk, the computer or the volume: to hear a track, they ask.
- Since 2.70, the guest talks in an interlude (over the start of the track if interludes are set to 0), and does most of the talking (since 2.74.0 a bit more than the host, about 55 to 60 % of the words, in lines of three sentences at most, the host prompting in between, and a listening tip for the listeners at most once per visit; before, at least two thirds). When it is time for an idea (2.79.0: every other segment, never on arrival), the guest teaches listeners one from their field (an instrument, a technique, a bit of history, a word of the trade, how to listen), linked to the track or its style through the track and style sheets, never the same idea twice from one visit to the next. Their lines are written at full power (Claude Opus or Gemini 4 Argon, up to 8 lines and about 200 words), whatever the power setting; with only a free Gemini key, at Normal power.
- During the visit, the music stays in the guest's style or a close one (a rock record-shop owner also hears pop-rock, metal or blues, never film music), among the styles of your selection. When the guest is announced, the planned tracks of another style are replaced (in a fixed selection, the guest's tracks move to the front instead). Team characters are not affected.
- **Their suggestions** (2.73.0): once during the visit, instead of explaining an idea, the guest asks whether a track in their style can be played and makes the case for it (since 2.79.0 it is a request, and it comes after their first story). The host either says yes and introduces it, or makes a counter-offer: they argue it out in a few lines, the host's track plays now, and the guest's track plays when they leave, as promised. On the way out, a specialist leaves their selection of two or three tracks, which the host introduces after they've gone ("Tom's selection"). Mood DJ decides whether the host accepts (a bit more than half the time). All of these are real tracks found on YouTube Music, with the same filters as the hosts' picks (blocklist, "I don't like", already played, styles kept apart, artists of a "special" show). They come from a single AI request per visit, made when the guest is announced, at the same full power as the guest's lines; they show in **Up next** ("suggested by Tom", "counter-offer from Jeff", "picked by Tom") and never cut ahead of tracks already announced in a lineup. A team character also suggests a track, like a friend dropping by the studio, without a selection. **History** keeps each visit's tracks (**What the guests suggested**), to play again or save as a playlist (**Tom's tracks as a playlist**).
- With two hosts, each welcomes guests in turn: a returning guest meets the host who did not welcome them last time, and a newcomer meets the host who did not welcome the previous guest. During a visit, the guest then talks with one host and the other in turn (2.78.0). The host talking keeps their own voice, personality, memories and track picks. No true-or-false bet is played while a guest is talking: the bet and the score belong to the two hosts.
- Each speciality keeps its guest from one show to the next (same name, voice, style and quirk), and the host remembers them.
- **Guest specialist** (Show tab › Who drops by the studio): a slider from Never to about every 20 minutes (default: about every hour). It is a time between two visits, not a percentage: it starts when the last guest has left. **Past guests** lets you forget one: someone new will come for that speciality.
- Needs an AI key for the texts and the Gemini voices. Guests use the same sources as the hosts and never claim to have met an artist.
- **A voice of their own** (2.68): a guest never gets the voice of either host, with or without the duo, nor a voice you could mistake for theirs: same gender, same pitch and same temperament (calm, lively, clear or grainy; the pitch of each Gemini voice comes from AI Studio's labels). When the voice of their style doesn't fit, Mood DJ picks another one, at another pitch than the host of the same gender, tied to the guest's first name so they keep it from one visit to the next; specialists also avoid the team characters' voices. Their voice direction is their own too (someone visiting the studio, not a presenter), never a host's, plus a line that sets them apart from the host welcoming them (a higher or deeper register). The debug log gives each guest's voice.
- **Team characters** (Hosts tab, 2.50): regulars of the station who sometimes come on air in the guest slot. Each team has its own, kept with the team (and with **Save as a new team**); ready-made teams come with none. **Add a character**, then fill in their card, as for the hosts: a name and whether they are a woman or a man; who they are in a few words ("the barmaid from the bar across the street"); a profile (personality, how they talk, what they keep to themselves); how often they drop by (**Often**: about one guest slot in two; **Sometimes**: never twice within six hours; **Rarely**: never twice within twenty hours); how long they stay (since 2.78.0, in minutes: **Hangs around**, 45 to 75; **A while**, 25 to 40; **Briefly**, 10 to 20); and, with Gemini voices, their voice (**Hear their voice** (2.77.1) plays a ready-made sentence in their voice and direction, a single voice request with no segment written by the AI; **A visit** writes and plays them coming on air; since 2.77.1 an automatic voice follows the temperament of their profile and voice direction — calm, lively, clear or grainy — and differs from the host of the same gender in temperament, and in pitch when possible; voices that could be mistaken for a host's are not offered and show "close to" and the host's name, and a voice chosen earlier that has become too close gives way to the automatic one on air) and its direction. One card is open at a time; **Remove this character** can be undone for a few seconds. Up to six per team. When the team has characters, they take about six guest slots in ten, each once per show at most; the other slots stay with the specialists. The hosts also know them between visits. They are not music experts: they chat in their own way (since 2.73.0, they can also suggest a track they'd like to hear; the host introduces it), no fact sheet is looked up for them, and the AI is told not to invent anything about their lives beyond their profile; a character with no description is introduced as a regular of the station. **They come on air** switches them all off. In **Past guests**, forgetting one of them only resets their visit count.
- **Regulars hang around** (2.78.0): a character stays in the studio for their whole time. They chat with one host, then with the other, or say nothing for a segment or two (the hosts carry on, at most with a passing mention). With a paid key, the duo and Gemini voices, their arrival, their departure and one or two moments of the visit are played by all three: two to four voice requests instead of one for that segment (one per line if Flash TTS is down). With a free key only, they talk with one host at a time. Listeners know them after their first visit: from then on they are announced by first name only, and Mood DJ cuts the introduction if the AI writes it anyway.
- **Quick drop-in** (2.70.7): with a paid key (Claude, or Gemini with billing), the duo and Gemini voices, one character can also stop by for a single interlude while both hosts are on air: three voices. They come in for a simple reason taken from their profile, say a line or two in the middle of the exchange, and leave; the hosts then launch the next track. Since 2.77.1, as listeners can't see anyone come in, a host greets them by name (or the nickname in their profile) just before their first line and names them again when they leave (the debug log says whether it happened), and in Wild tone the character speaks as in Expressive, so a calm character stays calm. At most once per show, after the first three tracks, never during a guest visit, a dedication or a game; a character who has not been on yet that show comes first. Their voice is requested separately (two or three Gemini requests instead of one for that segment); if Flash TTS is down, everything goes to Flash-Lite, one line per request.

### Games

The **Games** share of the mix (Show tab › What they talk about; 5 % by default, never at 0 %). Since 2.77.0, eleven games, ticked under the share (all by default, at least one):

- **True or false** (below).
- **Guess the year**: one host makes the other guess the release year of the next track, answering only "earlier" or "later". The year is read by Mood DJ from the MusicBrainz sheet.
- **Who sings?**: up to three clues from the sheets, hardest first, one per line, never the name. Since 2.74.1 the AI gets the exchange line by line: the co-host guesses after each clue, and when they find it they say the name themselves before scoring; the clues after it are never given. If they give up, the host gives the answer while introducing the track.
- **Three answers**: a question about the next track with three choices.
- **Odd one out**: four musicians, one never played in the next band (a real musician from the track just played, or a famous one).
- **The duel**: the track just played against the next one, which is longer? Durations are exact.
- **Where are they from?**: three places, one is right (read from the sheet).
- **Before fame** (2.77.0): which other job did the artist have, besides music? Three answers, the real one read from Wikidata.
- **Word for word** (2.77.0): the English title of the next track, translated literally into French; the other host finds the real title.
- **Higher or lower** (2.77.0): a number to guess (the track's length, the year the band was formed, how many members), answered "higher" or "lower".
- **Myth or fact** (2.77.0): a surprising story about the artist; Mood DJ draws whether it is true (from the sheet) or a harmless made-up legend, always corrected.

Mood DJ decides the outcome (who wins, at which clue, where the right answer is), keeps the score and the forfeits (since 2.74.0 the AI gets both first names with their roles, the host who asks always opens, and the score comes with who leads; since 2.74.2 the hosts take turns asking, and the point goes to the one who answers if they get it right, otherwise to the one who asked; since 2.78.0 the last eight games are remembered from one show to the next: the first game goes to the host who didn't ask the last one, and a host who has been losing gets better odds, from 20 to 80 %); the same game never comes back before two others. Alone on the mic, the games are put to the listeners with a short pause before the answer. Without a reliable sheet, only the duel can be played.

### True or false

- **Two-step bet** (on Every track, when a lineup opens): a true-or-false about the second announced track. The co-host bets (you can too, in your head) and the answer comes just before that track.
- Sometimes it's an open question ("do you know why this song almost never came out?") answered at the same moment.
- **Express** version, now and then: question, bet and answer in one announcement.
- Mood DJ draws at random whether the statement is true and whether the co-host is right. The score is kept for the show, and the loser sometimes gets a small forfeit.
- A false statement is only about a harmless detail (a year, a place, an instrument, a number), never a death, illness, accident, legal affair or private life, and never a fake quote. The true version is always given. If you skip the track, the answer comes at the next segment.

### End-of-show recap

Show tab › **End-of-show recap** (on by default): when a selection reaches its length, or after **End the show** (Now playing), the hosts wrap up over a background bed — a memory or two, the guests, the game score and the next show on the schedule. It needs an AI key and at least three tracks played. **Stop** and the **Timer** end without a recap.

### Test buttons

The Show tab has **Test** buttons next to Interludes, Trivia, Off-topic chit-chat, Guest specialist and Host emotions; in the Hosts tab, each character's card has one. The trivia and guest tests use the current track, or a classic if nothing is playing.

---

## 5. Dedications and requests

In Now playing, during a selection, the **Dedication or request** card: **For**, **Message (optional)**, **Requested track (optional)** and **From**, then **Send on air**.

- Without a requested track: the hosts read the dedication just before the next track (or the one after, if its announcement is already on its way), even if no announcement was planned.
- With a requested track: Mood DJ searches YouTube Music for it and plays it right after the current track, presented as a request.
- For a birthday or a celebration, the hosts send their wishes (with applause if sound effects are on).
- The message is read as is, never as an instruction; a hurtful word is not read.
- A dedication addressed to one of the hosts (2.74.0) is played by both: the other one reads it, and the one it is for reacts.
- In Up next, the tracks concerned show "· dedication" or "· request". Without an AI key, the dedication is read in one simple sentence.

---

## 6. Languages

Hosts › **Radio language** and Settings › General › **Interface language**:

- **Interface language**: Automatic (Chrome language), Français or English. On Automatic, the interface is in English as soon as Chrome isn't set to French. The panel, messages, remote and keys page all switch.
- **Radio language**: French, English, German, Spanish, Italian, Portuguese, Dutch, Polish, Swedish, Danish, Norwegian, Finnish, Czech, Turkish, Japanese, Korean, Arabic, Hindi. The AI (Claude or Gemini) writes directly in that language and the multilingual Gemini voices speak it. You can have an English interface and a German radio. Since 2.77.6, every voice direction starts with the accent (France, United States, Germany, Spain, Brazil…), for hosts, guests and characters, and the AI writes in the same variety of the language. Google has no accent setting, so this lowers the risk of a stray accent without ruling it out; if a **Voice direction** you wrote mentions an accent, yours is used instead.
- **Accent (2.77.7)**: with the Gemini voices, each voice has its own accent menu right below it: each host, and each character of the team. The list follows the radio language: French (France, South of France, Quebec, Belgium, Switzerland), English (United States, Southern United States, United Kingdom, Scotland, Ireland, Australia), German (Germany, Austria, Switzerland), Spanish (Spain, Mexico, Argentina), Portuguese (Brazil, Portugal), Dutch (Netherlands, Belgium), Arabic (Standard, Egypt). A language with a single accent has no menu. The AI writes with that country's words, without spelling the accent out or making it a topic. Guest specialists take the hosts' accent when both share the same one, otherwise the default. The accent is kept with the team. The test button speaks a line in the radio language for every language that has this menu.
- **Without an AI key**, the hosts use ready-made phrases: in French for a French radio, in English for every other language.
- With the computer voice, a voice for that language must be installed on your computer.
- Rare case: a one-word song title identical to an interface label ("Pause"…) may be translated on screen.

---

## 7. Shows schedule, wake-up and history

### Show schedule

Show tab › **Show schedule** › **New show**: name, days, start time, length (or continuous) and vibe (one of My vibes — which also brings its show formula — or your current settings). At the set time, Mood DJ starts the show by itself and the hosts announce it by name ("Thursday night rock"). Each show can be paused, edited, deleted or started now (**Start now**).

### Gentle wake-up

An option for a scheduled show: if no YouTube Music tab is open, Mood DJ opens one; the volume starts low and rises over three minutes; the hosts take a morning tone and give the time. Without a chosen vibe, the Wake-up moment is used. If you touch the volume while it rises, the rise stops and your setting stays; a show stopped on the way gives your usual volume back (2.77.9).

For the schedule to work, Chrome must be open and the computer on (not asleep). Depending on Chrome's settings, a tab opened on its own may wait for a click before playing sound.

### History

**Now playing › History** (a tab of its own until 2.46) logs each show as it goes (nothing is lost if the tab closes): date, length, vibe, show formula, tracks (including the ones you skipped), guests, game score and dedications. For each show: view the tracks (and listen to one again), what the guests suggested (2.73.0: their suggestion, the host's counter-offer, their selection, each visit with its own playlist button), **Reuse this vibe**, **Save as playlist**, **Delete**. The last 60 shows are kept.

**On-air history** (2.77.0): under the history, **Download the history** saves a text file with everything that went on air over the last 30 days, day by day and in order: each show, each track (with its time and who picked it), each segment (its kind, what was said, the game and its outcome, the guest, your 👍). The hosts' flashbacks come from the same history.

---

## 8. Likes, dislikes and blocklist

- **Like** (heart) in the mini-player likes the track in YouTube Music.
- **Dislike** (thumb down): the track is marked in YouTube Music and never comes back in Mood DJ selections. Since 2.70, it is no longer cut: it plays to the end, and the message offers **Skip** to cut it anyway, and **Never again …** for the artist. It doesn't come back under another name either ("– Remastered", "(Live)", an extra featured artist), nor as a host's pick. A second click cancels. Settings › Playback and library › **Forget my Dislikes** clears them all. Since 2.61, YouTube Music's own thumb down does the same during a show, and its likes and dislikes outside a show update Mood DJ's lists too.
- **My Likes**: **Refresh my Likes**, and **Sort all** to have the AI sort them by style and energy (done once, kept in the browser). Unsorted Likes are also sorted in the background.
- **My discoveries**: every track discovered and sorted joins your personal catalog (up to 20,000 tracks), also used by catalog selections. You can turn them off or clear them in Settings › Playback and library.
- **Blocklist**: a blocked artist never plays again, whatever the source, even as a featured artist. Add one from the thumb-down message (**Never again …**), from History (the no-entry sign next to a track) or in Settings › Playback and library › **Blocklist**. An artist added while playing is skipped immediately. The same card lists your Dislikes, which you can remove one by one.
- Skipping a track tells Mood DJ something too: an artist you often skip comes back less. It fades with time: one skip less every 30 days (2.77.9).

### Playback settings

Settings › Playback and library:

- **Mood DJ takes priority** (on by default): during a selection, YouTube Music no longer switches tracks by itself. Its Next button, Shift+N and the next media key skip within Mood DJ; Previous is blocked (see below). If you click a track in YouTube Music yourself, it plays in the mix, then the selection resumes. YouTube Music's "Still there?" window is confirmed automatically. Turned off, Mood DJ pauses when you start another track, and **Resume** restarts the selection.
- **No autoplay on load**: when the YouTube Music page reloads, Mood DJ keeps it paused for 45 seconds until you start something.
- Previous does nothing during a show (since 2.61): it is greyed out, and a message says so. Outside a show it is YouTube Music's own.

---

## 9. Trivia and sources

To keep the hosts from inventing things, Mood DJ gives them short fact sheets. Without any key:

- **Wikipedia**: the song's article, the artist's article, the style's article, and the day's page for "It happened on…". When an article isn't found in French or English, Mood DJ finds it in another language through Wikidata, and the hosts translate it.
- **YouTube Music**: the artist's page.
- **MusicBrainz**: band formation, members and instruments, first release of the song, writers, producer, studio, samples, number of covers.
- **Wikidata**: awards, genres, labels, influences, country, release date, gold records.
- **Deezer**: the track's popularity and release date.

How the right sheet is found:

- A band name is searched whole ("Earth, Wind & Fire", "Simon & Garfunkel", "Bob Marley & The Wailers"); only a real collaboration ("Lady Gaga & Bradley Cooper") falls back to its main artist.
- For the song, the article about the song is preferred to the album of the same name; if only the album's article exists, it is given to the hosts as the album's story, not the song's. An article is kept only if it names the artist, as whole words.
- For the first release, MusicBrainz's original recording is used, not a concert or a later version.
- The song's sheet comes before the artist's article, so it is never the part that gets cut.
- With no sheet at all for a track, the hosts don't tell a story: another conversation takes its place. They are also told that they cannot hear the music, so they never describe a sound, an instrument or a passage the sheets don't mention.
- A story counts as "already told" (and is avoided for 90 days) only once it has actually been said on air.

With a free key (Settings › AI and keys › **Optional keys** › **Trivia sources**; each has a **Test** button):

- **Last.fm**: listener counts, listener tags, album, artist bio. With Mix from this track, Last.fm's close artists are added to YouTube Music's.
- **Discogs**: original release (label, country, format), precise styles, detailed credits (producer, musicians, engineers).
- **Setlist.fm**: the artist's last concert and the song's place on stage (played at almost every show, often as opener or encore… or never).
- **Song lyrics** (2.64, Show › What they talk about since 2.71.0, **off by default**): when YouTube Music has the lyrics of a track (its Lyrics tab), the hosts read the start of them (about 1,800 characters) for the previous and the next track, to know what the song is about: sharper intros, back-announcements and comments. They never quote them on air, not a line, not even translated word for word: if a segment copies six words in a row from the lyrics, Mood DJ has it rewritten once without them (the debug log says so). No other key to create, but each announcement costs the AI more: with a free key it runs out much faster, hence off by default (the warning is in the setting's tooltip). Once switched on, it stays on, like every setting. **Test on the current track** looks for the lyrics of the track playing without sending anything to the AI.
- **Upcoming concerts** (Show › What they talk about since 2.71.0, off by default): when the artist has dates announced in the next 9 months, the hosts slip in a short concert flash (date, city, venue or festival), at most once every 3 days per artist — "near you" if it's in your weather city. The dates come from a Google search run by Gemini with your Gemini key: no other key to create (Ticketmaster has been removed). Google may bill these searches at its own rates; Mood DJ runs at most twelve a day and keeps each answer for five days. The hosts present the dates as announced, and give the month rather than the day for a long run in the same venue. The Now playing tab shows where the dates of the last flash came from, with Google's search suggestions. **Announced concerts** chooses the country (France by default, Belgium, Switzerland, Canada, Luxembourg or worldwide). Never prices or ticket links on air.

Fact sheets are kept for 60 days.

---

## 10. API keys (strongly recommended)

> **API keys are what bring the radio to life**: hosts who write real announcements about every track, natural voices in solo or duo, trivia, guests, games and concert dates. **A free Gemini key from [aistudio.google.com](https://aistudio.google.com) already unlocks a lot**: with only a Gemini key, both the voices and the texts work.

Without any key, Mood DJ still works in a limited form: built-in catalog, ready-made phrases and your computer's voice.

### Where to enter them

Settings › **AI and keys** (the first sub-tab since 2.71.0) › **Enter key…**, or the remote › **API keys**. Keys are typed in a secure page of the extension, not in the YouTube Music page. Once saved, a key is never shown again: to change it, paste a new one. All keys are optional.

### Which key does what

- **Claude** (Anthropic) or **Gemini** (Google) writes the texts: announcements, interludes, guests, recaps, selections described in words, added styles and the sorting of your tracks. Choose in **Who writes the texts?**. If the chosen engine has no key or fails (outage, limit reached, no credit), the other takes over if its key is saved.
- **Gemini** also provides the hosts' voices.
- **Last.fm, Discogs, Setlist.fm**: extra trivia (see section 9). Upcoming concert dates use the Gemini key.

### Gemini (free and paid)

- Free key: on [aistudio.google.com](https://aistudio.google.com), **Get API key** button, in a project **without billing**. A Google AI Pro subscription does not include a key, but the free key is enough.
- On the free tier, quotas are limited and Google may use the text sent to improve its products.
- Optional **paid key, as backup**: used when the free key hits its limit (per minute or per day). The two keys take turns: the free one refills every day, the paid one covers the gap. As long as one of them answers, nothing is shown; when neither does, the message says which key is in which state and when the free one comes back. It also takes over when Google asks for a payment or refuses access on the free key, which is then retried once an hour (2.77.9).
- **Gemini model** for texts: Gemini 3.8 Flash (fast, recommended) or Gemini 4 Argon (newer, more expensive). If Google renames a model, Mood DJ picks the latest Flash by itself. For voices: Gemini 3.8 Flash TTS (best quality) or Flash-Lite TTS (more economical).
- If Google refuses a key, the message says which one (free or paid) and why. If the free key is refused and a paid one is saved, the paid one takes over.
- Error 402: the key's Google project uses prepaid billing with no credit. Free fix: create a key in a **new** project without billing. Paid fix: add credits at aistudio.google.com/billing ($5 minimum).

### Claude

1. On claude.ai: Settings › Billing, "API credits" section, then "Link organization" to activate the API credits included in a Max subscription.
2. On platform.claude.com, create an API key just for Mood DJ. You can set a spending limit there.
3. Paste it in Mood DJ, then **Test**.

### When a key stops working (2.77.2)

Mood DJ keeps the status of each AI key (Claude, free Gemini, paid Gemini), with the date: **refused** (deleted, disabled or expired: it won't come back by itself), **out of credit** (Anthropic account or prepaid Google project) or **access denied** (the Google project refuses). It keeps only a fingerprint of the key, never the key itself, so a new key starts afresh.

- Under each key in Settings › AI & keys: what's wrong and since when, what Mood DJ does meanwhile, or "Checked today at…" when all is well.
- A banner at the top of the panel when a key no longer works, with **Open AI & keys** and **Later** (hidden until the next day, or until something else breaks).
- A refused key is set aside: Mood DJ no longer tries it until you replace it (or a **Test** succeeds). A refused Claude key hands the texts to Gemini if it has a key; a refused paid Gemini key no longer counts as paid (no flash visits, guests at Normal power unless you chose Full). Out of credit: Mood DJ keeps trying, and it works again as soon as the account is topped up.
- **Test** under each Gemini key, free and paid separately (before, the paid key was never tried while the free one held up): a tiny text request with that key only — a fraction of a cent on the paid key. Also on the keys page.
- Once a day, at startup, each key asks its service for its list of models: free, and enough to spot a deleted or expired key before the free key runs out. It does not tell whether billing is still active.
- Messages: "Claude credits used up" in plain words, with the link to console.anthropic.com; a refused paid Gemini key is no longer announced as coming back by itself.

### Other keys

- **Last.fm**: sign in at last.fm, go to last.fm/api/account/create, paste the "API key" (not the secret). Since early December 2026, Last.fm refuses some keys unless their owner has a Pro subscription ("Pro Required"). After such a refusal, Mood DJ stops asking Last.fm for 24 hours and says so under the key; a new key, or a successful **Test**, lifts the pause.
- **Discogs**: on discogs.com, Settings › Developers › "Generate new token".
- **Setlist.fm**: create an account, then setlist.fm/settings/api.

### AI power

Settings › AI and keys › **AI power**, for the hosts' scripts:

- **Economy** (default for a new install since 2.65.1, so a free key doesn't run out before you've tried Mood DJ): short scripts written by the lightest model (Claude Haiku 5.5 or Gemini 3.8 Flash), a duo of three lines at most, no host memory, no station universe, no tracks picked by the hosts. The cheapest.
  With a free key, this is a demo of Mood DJ, held back on purpose to save the key; the full version needs a paid key (Claude, or Gemini with billing). Since 2.66, when a paid key arrives while you're on Economy, a message offers **Switch to Normal** (or **Unlock everything**, which also turns on the Gemini voices), once. Nothing changes unless you press it. The keys page opens in another tab, so the message waits until you're back on the YouTube Music tab (2.66.1); after saving, the keys page tells you to go back there. The keys page also says it all in a **Free key: a demo** box.
- **Normal** (the default before 2.65.1; an existing install keeps its setting): the model you chose writes the scripts, with personalities and memories.
- **Full power**: the most powerful model (Claude Opus 5.5 or Gemini 4 Argon) writes longer, more polished dialogues (except over track intros). Livelier, but more expensive (with Claude, about twice the price of Sonnet) and a little slower; announcements are prepared in advance, so you don't hear the difference.

Claude Opus 5.5 can also be picked directly as the **Claude model**. Since 2.77.9, so can Claude Sonnet 5.6 and Claude Opus 5.6, at the same prices as the 5.5 models; Sonnet 5.5 stays the default. If you pick an Opus, Full power uses that one.

### Today's usage

Under the call cap, **Today’s usage (estimate)** shows the estimated cost of Claude since midnight (from Claude's public prices and the usage each answer reports, cache included) and the number of Gemini calls with the free and the paid key. Gemini paid calls are billed by Google at its own prices.

### Spending cap

**Hourly call cap**, counted separately for the scripts and for the Gemini voices. On **Automatic**, it follows the AI power: 40 scripts and 60 voices per hour in Economy, 150 and 150 in Normal, 300 and 300 in Full power. You can also set 20, 40, 80, 150 or 300 per hour. Beyond that, calls are refused with a message saying how many minutes to wait, and the hosts switch to ready-made phrases. This cap does not replace a spending limit set in the service's console.

---

## 11. Backup

Settings › Log and backup › **Backup**:

- **Export**: a file with your settings, your sorted Likes, your discoveries and the hosts' memory (anecdotes already told, artist pages, fact sheets). API keys and the debug log are never in the file.
- **Import**: puts that file back into Mood DJ, here or in the Mood DJ app (that's how you move from the extension to the app). Stop the current selection before importing.

---

## 12. Privacy

- Keys stay in your browser and are only sent to their own service.
- Keys are entered in an extension page, so YouTube Music's scripts can't read what you type; the Mood DJ panel is closed to the page's scripts too.
- Settings › **About** has the legal notice, privacy policy (what goes to which service), AI transparency, and sources and credits.

Full details: [legal.en.html](legal.en.html).

---

## 13. Troubleshooting, good to know, limits

### If something goes wrong

- Reload the YouTube Music page after installing or updating the extension.
- In `chrome://extensions`, Mood DJ's **Errors** button shows what went wrong.
- To report a bug: Settings › Log and backup › **Report a problem**, **Download** the debug log, then **Send an email** to biduletrash@yahoo.com describing what happened. The log keeps the last 4,000 events in this browser and contains no API key.

### Good to know

- With a free YouTube Music account, ads play normally: Mood DJ waits for them to end.
- If the internet connection drops (2.77.9), Mood DJ keeps looking for the next tracks and the show resumes once it is back, for up to five minutes.
- For "made for kids" content, YouTube forbids the mini player, so Mood DJ keeps the big player page open during those tracks.
- An artist never comes back within the next 3 tracks, and rarely before 6.

### Limits

- Track energy is an estimate, not a measurement of the sound.
- **Current** depends on the new-release playlists YouTube Music offers for each style; for rare styles, Mood DJ widens to the 2020s.
- Mood DJ relies on how YouTube Music works internally. If YouTube changes its site, some features may stop working until the extension is updated.
- Synthetic voices interpret tones and emotions; the result can vary from one time to the next.

---

© 2026 Breizhad. All rights reserved. Private use only.

Independent project, not affiliated with YouTube, Google or Anthropic.
