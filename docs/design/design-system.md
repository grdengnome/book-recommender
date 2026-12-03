# Design System

> **Status:** Living · The shared structure, five themes, motion and the reveal book. Illustration rules are in [art direction](./art-direction.md). Last reviewed Nov 1, 2026.

*How the app looks and why. Decisions behind it are in [`decisions.md`](../decisions.md) §13; what each screen does is in [`spec.md`](../product/spec.md) §4. Mockups live on the design canvas (private link, held by the owner). Last updated Dec 2, 2026 (product name line).*

---

## A living design

The design is not locked. Current screens will keep being refined, and more themes and screens will be added over time. What stays fixed is the shared structure (§3) and the principles (§2). Changes are made on the design canvas first, then recorded here. The artwork in the mockups (snapshot in [`prototypes/`](../../prototypes/)) is strong: preserve and reuse it when screens are built, rather than redrawing from scratch.

## 1. Brief

- **Product name:** "the book recommender" until branding is final (decision 1.13). "Squirmly" (decision 13.77) is paused, not chosen.
- **For:** readers first. The book nerd who cares about the whole presentation of a book, not just the story.
- **Feeling:** Epic, Clean, Colorful.
- **The idea:** getting a book should feel like an event, in a world built from great book covers.

## 2. Principles

1. **Clean, never quiet.** Few words and one idea per screen, but every screen has personality. Regular screens run at about 7–8 out of 10 in energy; the reveal is the 10.
2. **Covers are the art.** Book covers dominate wherever a book appears.
3. **One world, varied screens.** The app opens in a different theme each visit. Themes share one structure, so it always feels like the same product. The Café Bookshop is the home theme behind them all (see §5).
4. **Every part of a theme carries the theme.** Fonts, button shapes, input fields, cards, and wording all change with the theme, not just colors.
5. **Storytelling framing.** Screens read like the opening of a story in that theme's genre.
6. **A different corner of the world on every screen.** Within a theme, each screen shows a new setting from the same world, so a session reads like a story and never repeats a scene. Palette, light source, fonts, and the worm tie the settings together. Settings per theme:
   - **Café Bookshop:** two shelves, one shelf, rainy window, spill.
   - **Mystery:** street, desk, office window, dead-end alley.
   - **Fantasy:** castle, crossroads, cauldron, crystal ball, dragon.
   - **Superhero:** skyline, headquarters, open sky, storm.
   - **Sci-fi:** planet, porthole, black hole, moon dish, asteroid field.
7. **The worm appears everywhere, subtly.** One small worm per screen, dressed for the theme (see §6).

**Avoid:** busy or wordy screens, saturation with no hierarchy, plain spreadsheet-style displays, generic stock illustration.

## 3. Shared structure (identical in every theme)

Themes never change what is on a screen or where it sits. They change how it looks.

**Question screen, top to bottom:**
1. Header: wordmark left. No question counter, because the number of questions varies.
2. Scene: a themed illustration.
3. Question: one sentence, in the theme's voice. It is the largest text on the screen, with one key phrase in the accent colour and a quieter lead-in line above.
4. Title field with a label.
5. Up to two suggestions (cover thumbnail, title, author), plus "use what I typed."
6. One primary button, pinned to the bottom.

**Reveal screen (one book per screen), top to bottom:**
1. Header: "one of three" marker.
2. Cover: about 284 × 426 on a 390-wide phone, the largest element on the screen.
3. Title, author, and a one-line "why it's for you."
4. Two buttons: more detail (secondary), next pick (primary).

**Follow-up question screen:** same as the question screen, with a shorter scene and up to four tappable answers plus a free-text "say it your way" field in place of the title field.

**Loading screen, top to bottom:**
1. Header.
2. Scene (the richest scene in the theme; this is the longest wait). The scene leads: about 18% larger than in the static mockup, running nearly edge to edge.
3. The reflect-back of what the user asked for, shown as an object in the scene (Café Bookshop: an order ticket hanging from the shelf), about a quarter smaller than in the static mockup.
4. Headline ("Checking the shelves") and an honest wait estimate ("About a minute or two"), both small so they don't dominate.
5. One author fact, unboxed, with the author's name.
6. Progress: three bars, no wording.
Each section gets clear space around it so nothing reads as a wall of text.

**Rejection read-back screen:** question ("Did I hear you right?"), the taste summary on the same object used on the loading screen, and two buttons (fix it, look again). The first rejection step reuses the follow-up question layout.

**Error screen:** scene, headline, one plain sentence on what went wrong, and two buttons (start over, try again).

**Attention signal (rejection and error screens):** these screens stay on brand but signal that something needs the user. Each theme has one attention colour used only here, on the highlighted phrase, a stripe on the question card, and a small header chip ("One more thing", "Hiccup"). The scene's lighting also changes: dimmed for rejection, off for errors. Fonts do not change. Colour is never the only signal; the chip wording and scene carry it too.

| Theme | Attention colour |
|---|---|
| Café Bookshop | Terracotta `#E8744B` |
| Fantasy | Ember `#B8430F` |
| Superhero | Villain purple `#7B2FBE` |
| Mystery | Neon-sign red `#E5604F` |
| Sci-fi | Alert magenta `#FF4F9A` |

**Reveal follow-ons:** an "all three" screen with the covers together, and a book detail screen (cover, why it's for you, the story, the non-obvious angle, "find this book," and the three feedback actions).

**Fixed rules:**
- Phone first: designed at 390 × 844. Tap targets at least 44px.
- Text contrast at least 4.5:1 (3:1 for text 24px and larger).
- Real buttons, links, and labeled inputs, so the app works with a keyboard and screen readers.
- The meaning of every question and button is the same in every theme; only the wording's flavor changes. If themed wording ever confuses, plain wording wins.

## 4. The five launch themes

Each theme is light or dark, whichever suits it. A user-facing light/dark toggle is deferred.

| | Café Bookshop | Fantasy | Superhero | Mystery | Sci-fi |
|---|---|---|---|---|---|
| **Concept** | A cozy bookstore café on a rainy day | An illuminated manuscript | A comic book | Film noir | A ship's console |
| **Mode** | Light question, dark reveal | Light page, dark reveal | Light | Dark | Dark |
| **Display font** | Barlow Condensed | Uncial Antiqua | Bangers | Limelight | Orbitron |
| **Body font** | Courier Prime | Alegreya | Comic Neue | Special Elite | Share Tech Mono |
| **Ground** | Whitewashed brick `#E9E2D4`, dark brick `#5A2A1C`, walnut `#4A2C1A` | Parchment `#F1E3C0`, night `#2A1B4A` | Yellow `#FFE14A`, cyan `#19B5E6` | Near-black `#0B0D12` | Deep navy `#060B14` |
| **Ink** | `#171311` on light, `#F3EAD8` on dark | `#2B1A12` | `#111111` | `#D9D4C7` | `#D8F6FA` |
| **Accents** | Amber glow `#F2A23A`, fern `#4F7F45`, teal `#3E7C7A` | Crimson `#9B1C2E`, gold `#F2C230` | Red `#C91D22`, green `#3DBE6C` | Amber `#E8B04A` only | Orange `#FF6B2C`, cyan `#36D6E7` |
| **Scene** | Walnut shelves on iron brackets, brick wall, rainy window, lamp, jars, mugs, ferns, comic covers as colour pops | Castle and moon in an arched window | City skyline, searchlight signal | Rainy street, lamppost, figure in a hat | Ringed planet, rocket, stars |
| **Question container** | Black poster card, cream type | Illuminated capital and running text | Speech bubble in a panel | Title-card text over the scene | "Incoming transmission" panel, cut corners |
| **Title field** | Cream label, typewriter text | Ink underline, italic | Thick-outlined box | Thin underline, typewriter | Terminal prompt `>` |
| **Primary button** | Walnut price tag | Ribbon banner | Outlined block, hard shadow | Thin double-line frame | Angled key |
| **Reveal treatment** | Cover on a walnut shelf, amber glow on dark brick, jar-label card | Cover in a gold arch, title on a ribbon | Splash page with a burst | Cover lit from above, blind shadows, rain | Cover in targeting brackets before a planet |
| **Voice** | "Rainy day. Pull up a chair." / "Turn the page" | "Once upon a time" / "Turn the page" | "Meanwhile, in the city..." / "To the rescue!" | "It was a dark and stormy night." / "Follow the lead" | "Incoming transmission" / "Launch" |

**Texture rules per theme:**
- **Café Bookshop:** low warm light, vintage browns, brick texture, 2px ink outlines, price-tag and jar-label shapes, organized clutter of small objects. Colour pops come only from covers.
- **Fantasy:** double-rule page border with corner jewels, arches, diamond bullets.
- **Superhero:** 4px black outlines, halftone dots, caption boxes, bursts.
- **Mystery:** near-monochrome, one amber accent, thin lines, rain. No stamps, tags, or pop-art devices.
- **Sci-fi:** scanlines, cut-corner panels, bracket corners, segmented progress.

## 5. Theme rotation

- A theme is picked at random on each visit and stays for the whole session.
- Themes are decoration: they don't imply the genre of the recommendations.
- Later: skin each reveal to the genre of that pick (needs a genre label per pick from the engine).
- **Café Bookshop is the home theme.** Screens outside a themed session (settings, profile, "How it works", and errors that happen outside a session) use it. Errors inside a themed session use that session's theme. It should support the other themes, not overshadow them. Open: whether it also stays in the random rotation.
- Later: shelf items that change to reflect the reader (for example, covers from their last session). Needs the app to remember a visitor, so not v0.
- Later themes: horror, historical, romance. Horror was held back because it's the most likely to feel wrong on the wrong request.

## 6. The worm

A small worm appears on every screen in every theme, as the brand's through-line. It is a supporting detail, never the focus.

- **Café Bookshop:** peeking out of a coffee mug.
- **Superhero:** flying over the skyline in a red cape.
- **Fantasy:** on the hill beside the castle, in a wizard's hat.
- **Mystery:** on the wet street near the lamppost, in a fedora.
- **Sci-fi:** floating beside the rocket, in a bubble helmet.

The worm now appears on every screen in every theme; the placements above are its question-screen spots, and each other screen places it within that screen's setting.

Rules: one worm per screen at most; drawn as a single thick wavy line with an eye; costumed with one prop per theme; never on the book cover itself.

- **Same mascot in every theme:** the worm keeps its mascot form everywhere (one wavy line, one eye, one prop). A theme costumes it; it never redraws it as a different character.
- **Superhero cape:** attaches at mid-body.

## 7. Motion: question screens

Settled in a tappable prototype (source: [`prototypes/motion-question-press.html`](../../prototypes/motion-question-press.html)).

- **Entrance order:** the question first, then the answers one by one, then the free-text field. On the first question, the question settles in about 0.9s, the first answer starts at about 0.8s, and each answer fades in over about 0.4s, 0.1s apart; the whole entrance takes about 2s. Later questions run the same sequence at about 60% of those durations.
- **Answer press:** the answer dips on press, stamps down with a small bounce, and fills with the theme's selected colour from the left. Its marker lights up, the scene's light source flares, and the other answers fade back. Under half a second in total.
- **Primary button:** hidden until there is something to submit. It appears when an answer is chosen or the first character is typed, and hides again if that is undone. Its space is reserved so nothing shifts.
- **Changing an answer:** tapping a chosen answer again unselects it; tapping a different answer switches to it.
- **Turning the page:** the whole screen swings away like a page.
- **Reduced motion:** when the device's reduced-motion setting is on, nothing animates.

## 8. Motion: answer formats

Prototyped for all five themes (sources: [`prototypes/motion-question-formats.html`](../../prototypes/motion-question-formats.html) for Café Bookshop, and the `-mystery`, `-fantasy`, `-superhero` and `-scifi` versions beside it).

- **Formats for v0:** pick one (existing), open text (existing), this or that, pick a few, and scale. Five is the cap for v0. Each question uses one format; a run mixes them so no two runs feel the same.
- **This or that:** two illustrated cards with an "OR" badge between them, plus a small "in between" option (for example "Somewhere in between", "A bit of both"). The card art moves gently on a loop (rain, steam, drifting clouds, a flickering flame); nothing complex. Picking a card lifts and stamps it; the other dims and freezes, and the OR badge spins away.
- **Pick a few:** mood tags styled as sugar packets (soft tint, coloured edge stripe, a raised shadow that presses down). Up to three; three small cups fill as you pick. A fourth tap wobbles the tag and the cups, and the label changes to "Tap one to swap it out". About 11 tags show at once; "More moods" swaps the unpicked ones for a fresh batch and keeps the picks. The open text field stays on this screen.
- **Rule out:** a pick-any question for turn-offs: gore, steamy scenes, animals getting hurt, sad endings, cliffhangers, long series, slow starts, huge casts, dense prose, plus one theme-specific item. No limit. A picked item is struck through with the theme's stamp (Café Bookshop "NO", Mystery "NO", Fantasy a "Nay" wax seal, Superhero "NOPE!", Sci-fi "BLOCKED"). An opt-out button clears them all.
- **Scale (heaviness):** drag a coffee cup along a shelf from Light to Heavy, across five stops (Feather-light, Easy going, Some weight, Hefty, Gut-punch). It snaps to the nearest stop on release. The coffee darkens and steams more as it gets heavier. Below it, books stack onto a shelf that sags, with the worm riding on top; at the heaviest stop the worm wobbles. Each theme has its own slider object and stack: Café Bookshop a cup and books, Mystery a magnifying glass and case files, Fantasy a candle and tomes, Superhero a mask and comics, Sci-fi a probe and cargo crates. Step wording varies by theme ([`question-bank.md`](../product/question-flow/question-bank.md)).
- **Length (hold to fill):** one gesture in every theme: press and hold, and a themed object fills past four levels. Café Bookshop pours coffee into a mug, Mystery types a page on a typewriter, Fantasy brews a potion in a cauldron, Superhero flies the worm up a skyscraper, Sci-fi fuels a warp core. Releasing settles it to the level reached. Each level is also a tappable card beside the object, which is how you go back down. Overfilling wobbles it. The four page bands are fixed; only the labels change (for example Sci-fi: A quick hop / Across the system / Interstellar / Another galaxy).
- **Each theme reskins every format:** for example Mystery uses case photos that develop into colour and evidence tags; Fantasy, illuminated plates with wax seals and ribbon banners; Superhero, comic panels with POW bursts; Sci-fi, holo screens that lock and angular chips.
- **A different scene per question** in every theme (for example Mystery: office, evidence board, crime-scene doorway, rainy alley, stakeout car). Scenes move gently.
- **Non-answer buttons** ("More moods", the rule-out opt-out) are rounded pills with a soft tint, so they never look like an answer.
- **Wording:** the themed name first, then a short line that starts with the plain meaning (for example "Turbulence — Mixed. Some wins, some losses."). Opt-outs say plainly that there's nothing to rule out, in the theme's voice (for example "No suspects. I'm open", "All clear. Nothing to block"). Avoid leaning on the same word across themes.
- **Haptics:** a short vibration at each step of the scale and the pour, where the device allows (Android; iPhone browsers don't support it).
- **§7 still applies:** question first, then answers; button hidden until something is chosen; tap again to undo; page turn; reduced motion.
- **Layout:** the café screen fits about 11 mood tags plus the text field. Themes with busier art may show fewer.

## 9. Motion: the reveal

Settled in tappable prototypes, done for all five themes (sources: [`prototypes/motion-reveal.html`](../../prototypes/motion-reveal.html) for Café Bookshop, and `motion-reveal-mystery.html`, `-fantasy`, `-superhero`, `-scifi` in [`prototypes/`](../../prototypes/)). The rules below apply to every theme; the wrapping and how it opens are per theme.

- **The cover is the main attraction.** It is the largest thing on screen, about 284 × 426 on a 390-wide phone. The clue chips, title, author, "why it's for you" line, and buttons are small and quiet.
- **Wrapping:** each pick arrives wrapped. Each theme has one wrapping, and it comes off the same way whichever reveal plays:

| Theme | Wrapping | How it opens |
|---|---|---|
| Café Bookshop | Brown kraft paper, crossed twine tied in a bow, and a tag with the pick number | The bow unties, the twine snaps, the paper tears down the middle |
| Mystery | A manila case envelope tied with string between two buttons, with a typed case label | The string unwinds, the flap lifts, the envelope drops away |
| Fantasy | A violet-plum leather book with a visible spine, page edges and brass corner guards, tied with a thin ivory ribbon from all four sides and closed with an irregular, glossy crimson wax seal | The seal cracks, the ribbon whips away, the leather dissolves into gold sparks |
| Superhero | A red foil trading pack with crimped ends and a starburst logo | The top strip peels and rips off, the pack drops away |
| Sci-fi | A sealed cargo capsule with two doors, hazard stripes, a glowing seam and a ring lock | The ring spins up, the seam flares, the doors slide apart with vapour |

  Fantasy's wrapping uses only the theme's own colours (violet, ivory, crimson, gold).
- **Starting the reveal:** the user taps the wrapped book itself; there is no button. The book wobbles every few seconds as an invitation, and a "Tap to unwrap" line shows on the first pick only. The prompt wording may vary by theme; only the café wording is decided, and the other four themes' wording is still a placeholder.
- **Suspense build (3s for pick 1, 1.8s for picks 2 and 3; see §10):** the room darkens, the light pulses, and three clue chips fade in one at a time: year, page count, and a one-word mood.
- **Reveal styles:** three for v0, one per pick. More will be added over time; never play the same one twice in a row.
  - **Pinball:** the book ricochets around the screen, spinning.
  - **Coin spin:** it lifts and spins on its axis, accelerating.
  - **Vanish and slam:** it spins away and disappears, the room blacks out, then it slams back in with a screen shake and shockwave rings.
- **Unwrapping (Café Bookshop):** the bow unties itself; then, on the flash, the twine snaps away and the paper tears down the middle and is thrown off to both sides. Each other theme opens its own way (table above).
- **Landing:** a flash, light rays turning slowly behind the cover, a burst of sparks, and a shine sweeping across the cover.
- **Scene props:** the worm and small scene objects fade out once the cover lands, so nothing sits behind the cover.
- **Details:** fade in gently after the cover lands, text first and then the buttons, so nothing competes with the cover.
- **After the reveal:** dragging across the cover tilts it with a moving shine. Tapping it brings it forward and enlarges it for a closer look, where it turns further. Tap again to put it back.
- **Backdrop (Café Bookshop):** bookshelves down both edges, string lights, and a pendant lamp lighting the cover.
- **Reduced motion:** when the device's reduced-motion setting is on, skip straight to the revealed cover.

## 10. The reveal book

Designed for Café Bookshop on October 14 and carried into all five themes on October 15, as the full reveal screen (390 × 844) in one private prototype, "Worm Themed Reveal Book" (private because it embeds publisher covers). Where it differs from §9, this section wins.

- **A 3D book, not a flat card.** A flat card was tested; the book wins on the phone, which is what matters. The cover dominates the screen and is never edited.
- **Format follows the edition's data:** paperback by default, hardcover when the edition says so (spec §4b).
  - **Paperback:** flush, slim cover, rounded corners, a scored hinge crease.
  - **Hardcover:** covers overhang the page block, a rounded spine with head and tail bands, a hinge groove.
- **Thickness** comes from the page count.
- **The spine is a designed surface,** not an afterthought: coloured from the cover's own left edge, the title reading top to bottom, the author's surname near the foot (dropped on thin spines), and a small worm "publisher mark" at the foot.
- **Rarity tiers:** Staff pick → First edition → Holy grail. How a tier is assigned is still open (decisions §12).

| Tier | Page edges | Cover foil |
|---|---|---|
| Staff pick | Natural paper | None |
| First edition | Gilded gold, with a travelling sheen | Gold foil sheen |
| Holy grail | Sprayed holographic rainbow, with glitter and a travelling sheen | Iridescent foil |

  The cover foil is a light band that follows the tilt, plus a soft colour bloom where the light hits. Never dots, and it never alters the art. Page edges are the showcase for rarity and should stay vivid.
- **Page edges look like real paper:** shading toward the covers, uneven fine page lines, slight grain.
- **Camera:** level, flat perspective, a gentle resting turn. Dragging turns the book to show the spine and edges.
- **Under the book:** a rarity badge with a diamond, then title, author, and a stats row (Year, Pages, Mood, Format: "Paperback" or "Hardcover"). Tight, even spacing.
- **Glow, rays and backdrop** take their colours from the cover.
- **Motion (first pass):** the book lands with a "slam" (in the real flow, after the theme's unwrap). To exit, it turns to its spine and slides away as if shelved. A full motion pass is still to come.
- **Five themes, one book:** the book is identical in every theme. The room, rarity badge, type, buttons, details panel and spine worm change per theme.
- **One slot for wrapping and book:** both sit in the same 284 × 426 slot, centred 275px down the screen. The wrapping is sized to the cover, so nothing jumps at the reveal.
- **Suspense length:** pick 1 builds for 3s, picks 2 and 3 for 1.8s. Tapping during any build tears the wrapping off.
- **Details arrive in stages** after the book lands: title and author at about 1s, stats at about 2s, "why it's for you" at about 3.5s, buttons at about 4.5s. The reveal gets full attention first.
- **Details panel per theme,** separating the cover from the words:

| Theme | Details panel |
|---|---|
| Café Bookshop | Jar-label card |
| Mystery | Noir title card |
| Fantasy | Manuscript panel with the title ribbon across it |
| Superhero | Comic panel |
| Sci-fi | Cut-corner readout |

- **Dark covers in dark rooms:** when a cover's edge matches the room, the book gets a soft light inside it, in the theme's light source. Mystery adds a wet-street glint; Superhero uses an ink line on the book's edges. Never a flat shape behind the 3D book: flat shapes looked boxy and lagged when the book turned.
- **Missing cover:** a themed placeholder in each theme's light material. A dark placeholder vanished into the dark rooms.
- **Spine worm:** wears its theme costume on spines 16px and up, plain worm below (props don't read on thin spines). Fantasy: wizard's hat; Superhero: cape at mid-body (§6).
- **Fantasy type:** book titles stay in Uncial Antiqua; stats use Alegreya. Title legibility is still to be checked with the glance test.
- **Glance test:** a check built into the prototype that shows a random reveal for one second, then asks a reader which book it was and how rare it looked.
- **How a pass is checked:** against a stress set of labelled test covers plus the 8 samples, in every theme; measured cover-to-room separation and text contrast (4.5:1); and the phone's real width (358px). These catch problems the best-case samples hide.
- **Ongoing:** keep developing the holographic sheen in future passes.

## 10a. The book detail screen

Designed for all five themes on October 17, in the same private prototype, "Worm Themed Reveal Book", against the engine's real text from saved runs (not placeholders).

- **Opening it:** "Open the book", or tapping the landed book. The cover swings open over 1.5s and the detail sheet grows partway through, so the detail feels like part of the reveal. ("Tell me more" was unclear.)
- **Layout, top to bottom:** cover; English title, with the original-language title below it; subtitle on its own line; author; year, pages and format; rarity. Then three sections:
  - **Why it's for you.**
  - **The story:** a 2–3 sentence summary the engine writes from the catalog description, verified by the description check. Left out when the catalog has nothing usable.
  - **A third section** whose heading the engine writes per pick (about 5 words at most). The angle isn't always obscurity; many users will know these books.
- **Actions, pinned at the bottom:** Love it; Not for me (reveals "Show me another"); Read it (swaps in another pick immediately). See spec §4c.
- **"Find this book"** has the commission disclosure directly under it, hidden on the Open Library fallback.
- **Engine fields it needs:** listed in spec §4b (card-ready output).
- **Checks:** 1,275 detail-screen contrast checks against 4.5:1, all pass; no tap target under 44px; nothing clipped.

## 11. Motion: the loading screen

Settled in prototypes, done for all five themes (sources: [`prototypes/motion-loading.html`](../../prototypes/motion-loading.html) for Café Bookshop, and `motion-loading-mystery.html`, `-fantasy`, `-superhero`, `-scifi` in [`prototypes/`](../../prototypes/)). Layout is in §3.

- **A living scene:** the scene stays alive for the whole wait. It is large and leaves little empty space above the progress bars.
- **Entrance, in order:** the theme's small card enters (below); then the headline fades in; then the progress bars. The author fact comes last (see below).
- **Per theme:**

| Theme | Living scene | Card entrance |
|---|---|---|
| Café Bookshop | Rain down the window, steam from the mug, twinkling string lights, skyline windows switching on and off, a breathing lamp glow, the worm swaying | The "Your order" ticket drops in on its string and swings before settling |
| Mystery | The detective at a rainy window, lightning, flickering neon | The case-notes card slides in |
| Fantasy | A bubbling cauldron in an archway | A scroll unrolls |
| Superhero | The caped worm flying over a city at sunrise, with drifting clouds | The mission box pops in |
| Sci-fi | A black hole with rotating swirl rings and a rocket being pulled in | The mission brief flickers on |

- **Progress:** three bars, no wording. Each fills when its engine stage finishes, and the one in progress shimmers. The headline does not change with the stage. The bars reflect real engine stages (spec §4b), never an estimate.
- **Author facts:** the first one arrives later than everything else, after the reader has settled in to wait (about 8 to 10 seconds in the real app), with a slow fade. After that they rotate with a slow crossfade, roughly every 12 to 15 seconds.
- **Hand-off:** when the last bar fills, the text fades out, the room dims, and the first wrapped book appears (the start of the reveal, §9).
- **Reduced motion:** when the device's reduced-motion setting is on, nothing animates.

## 12. Status

| Screen | Café Bookshop | Fantasy | Superhero | Mystery | Sci-fi |
|---|---|---|---|---|---|
| Question | Mocked | Mocked | Mocked | Mocked | Mocked |
| Follow-up question | Mocked | Mocked | Mocked | Mocked | Mocked |
| Loading | Mocked | Mocked | Mocked | Mocked | Mocked |
| Reveal, one book | Mocked | Mocked | Mocked | Mocked | Mocked |
| All three | Mocked | Mocked | Mocked | Mocked | Mocked |
| Book detail | Mocked | Mocked | Mocked | Mocked | Mocked |
| Rejection read-back | Mocked | Mocked | Mocked | Mocked | Mocked |
| Error | Mocked | Mocked | Mocked | Mocked | Mocked |

Mockups use placeholder covers and bracketed placeholder text. Real covers come from the catalogs (spec §4c). Reveal motion (§9) and loading motion (§11) are done for all five themes. The reveal book (§10) and the book detail screen (§10a) are designed for all five themes, with the detail screen checked against real engine text; motion is the remaining design step. Answer formats (§8) and question-screen motion (§7) are prototyped for all five themes. Superhero's length question is good for now but flagged for a later pass.

## 13. Building it

- Build each screen once against the shared structure. A theme is a set of values (fonts, colors, shapes, scene art, wording) applied to that structure.
- Adding a theme must not require changing any screen's layout.
- Fonts above are all on Google Fonts.
