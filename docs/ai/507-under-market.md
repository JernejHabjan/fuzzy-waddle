# The Market Below

[Issue #507](https://github.com/JernejHabjan/fuzzy-waddle/issues/507) · Campaign brief

**Portal copy** — Three market stalls have vanished. The well is taking orders. Grab your lunch and go downstairs.

Single-player, top-down action RPG. Aim for 60–90 minutes including side quests, with checkpoints every 5–10 minutes.
One handmade village, two stone entrances, a secret descent through the well and a playable festival.
Keep the existing Dungeon Crawler slot and URL.

## The first delivery

You are Pip, the new market porter, wearing a knight's helmet because the last porter mentioned falling apples.
On opening morning, Bea asks you to take a loaf to the well. Someone down there has paid in exact change.

1. Walk from the inn to Bea's counter. Take the loaf. Follow a trail of flowers to the well.
2. Lower the bread. A receipt pops up. **“Lovely. Now send the whole bakery.”**
3. Bea's stall disappears with a little puff. Two other stalls follow. The well burps. Bea stays behind holding a price sign.
4. Inspect the bare patch. A trail of flour leads west. A hopping slime is carrying the last bag.
   Chase it to the cellar or lure it with an apple from the roadside basket. Either teaches movement and interaction.
5. Downstairs, find a market already in progress. A skeleton is politely waiting for its change.

The square starts busy so the player feels the loss. Every return brings back a familiar landmark, a useful service
and a new neighbour. The mystery is why the people downstairs thought they had been invited.

## Walkable map

One 80 × 60 surface map on a proposed 16 px grid. North is up. Coordinates are tile centres from the top left.
Each line is a traversable path. The south loop is open from the start. The north path opens from below after the archive.

```text
                  Mushroom Common (40,8)
                /      ogre picnic       \
      Old Steps (14,14)               East Gate (66,14)
           |  A ↓                         ↓ B   |
      Flour Lane (14,30) ── Well (40,30) ── Signwood (66,30)
           |                 |    ↓ C            |
           |           Market (40,40)            |
           |              /         \            |
       Inn (18,49) ──────┘           └──── Study (62,49)
        start + bed                       map desk

  A  Pantry stairs ── Barrel aisle ── Checkout ── lift to Flour Lane
                           |             |
                       Spice room ───────┘

  B  Reading room ─── Statue gallery ── Registry ── exit to Common
          |                 |
          └── Quiet stacks ─┘

  C  Well landing ─── Underground square ── Dispatch hall
                            |                    |
                       Guest tables ──── return stairs to well
```

- **Square** — Two rows of three stalls at x 32, 44, 52 and y 36, 44. Leave a broad east–west aisle.
  Keep the centre path to the well clear. North row holds bakery, produce and books.
  South row holds tea, parcels and flowers.
  Bakery, books and parcels leave flower outlines behind. The other vendors stay open. The well is always visible on approach.
- **Inn and study** — Two enterable rooms. Place a bed and breakfast table in the inn, a desk and library in the study.
  Other houses get doorstep conversations. Keep roofs and tree crowns out of the walking lane.
- **Flour Lane** — A curving line of pale specks, barrels, apple pickup and a training clearing. No enemies inside the square.
  The first door stands open. The second has a book emblem matching the library pass from A.
- **Signwood** — Three signs disagree. The goblin has been turning them to send customers past his tea stall.
  Follow mushrooms for a cache or follow the book symbols to B. The east entrance remains reachable without the detour.
- **Common** — A ring of stumps, mushrooms and picnic tables. Opening the registry exit also clears the west shortcut.
  The ogre practises carrying plates here after the finale. Replay his challenge without risking story progress.
- **Wayfinding** — Give the player a pocket map after the first delivery. Mark visited doors, current errand, locked-door
  requirements and discovered shortcuts. Tap a landmark to pin it. An edge arrow points to the next reachable exit.

## Three outings

### A · The self-service pantry

Start with one slime in a wide aisle. Its landing ring teaches the dodge. Then a bat dives down a straight lane.
Barrels shelter the player. A side door leads to spice jars and a shortcut behind the checkout counter.
Most rooms are about 18 × 12 tiles, with a safe entrance and a clear return path.

At checkout three chests sit in a row. One sneezes when you approach. That's **Till**, a mimic who has swallowed
the bakery's receipt. Feed him the free sample on the counter or dodge his lunges until he bites two marked barrels.
He coughs up the receipt either way. Bring the bakery back and get a library pass tucked inside a returned book.
If fed, Till follows Bea home immediately. Otherwise he arrives later with a bill for dentistry.

### B · The overdue library

Meet **Dot**, a skeleton librarian. “I have been waiting eighty years for someone to return this. You've still got a week.”
The registry records every wish made at the well. To read it, face three knight statues towards the bookcase each guards.
Floor marks show the correct direction. Interact to rotate a quarter turn. A wrong turn wakes a bat once, then leaves a hint.

Take the short gallery route past an archer beast with clearly marked firing lanes, or fetch Dot's missing bookmark
in the quiet stacks to open the side door. The registry reveals Bea's old festival poster promising **free delivery
to every address, above or below**. The well wizard took it literally. Return the book stall, invite Dot upstairs
and use the registry's delivery address at the well to unlock C.

### C · The last collection

The parcel stall is buried in orders. **Wick**, the dispatch wizard, has been sending entire shops because nobody
taught the spell the difference between a bakery and a loaf. His assistant **Bram** is an ogre trying to carry it all.
The floor is beginning to buckle. Get the parcels off his back before the next collection.

- Use a 22 × 16 arena with three marked unloading bays. Start at its safe southern edge. Keep Bram and the next bay in view.
- Bram stamps twice, then charges along a striped lane. Stand in front of a bay and dodge sideways. A successful delivery
  lights the bay and drops a parcel. Alternatively, fill his stagger meter with attacks to make him put one down.
- After one delivery Wick starts miscasting fire walls with a clearly marked gap. After two, he telegraphs a fire circle
  around the player's previous position. Never cover the only escape lane. Missed charges leave time to reposition.
- At three parcels, Bram sits down and asks for tea. He becomes the first paid porter. Restore the parcel stall.
  Pick the festival venue. Upstairs fills the Common with monsters. Downstairs brings villagers to the guest tables.
  Both remain visitable, with different conversations and a group gathering at the chosen venue.

## People worth coming back for

| Person         | Interaction                                                                         | Visible payoff                                                                                         |
| -------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Bea, baker     | Choose apple bread or pepper toast before each outing.                              | One extra heart for the outing or a stronger first hit after a dodge. Her counter displays the choice. |
| Till, mimic    | Ask him to guard the tips or run lost property.                                     | He spits out a daily special after each outing or gives a clue to a missed chest. No real-time wait.   |
| Nib, goblin    | Expose the misleading signs or offer to draw him a proper advert.                   | Straight signs and a shortcut marker, or a tea stand in the woods with a free refill.                  |
| Dot, librarian | Bring her the bookmark or a pressed flower from the Common.                         | She reads monster tells aloud on request and writes them into the pocket map.                          |
| Wick, wizard   | Show him the poster. Choose “One loaf at a time” or “Teach the shops to walk home.” | The first festival delivery is a loaf or a whole stall that promptly vanishes again.                   |

Keep exchanges to two short lines per page. Pause danger during dialogue. Show what a choice changes before confirming.
Each character remembers one decision. On repeat visits, offer a one-line reaction and immediate access to their service.

**Growth** — Start with four hearts, a short melee swing, a dodge and two tea sips that heal one heart each.
Restock at the well or a checkpoint. The restored parcel counter lets you send a snack to any friend for a reply.
After A, equip either a charm that widens the swing or one that shortens dodge recovery. After B, learn a pulse that
interrupts small enemies and builds stagger on Bram. Swap charms freely at the study. Hidden chests contain recipes
and festival decorations. No mandatory grinding, timed errands or permanent losses.

## Combat the player can read

Proposed timings are starting points for playtesting. Enemy contact alone is harmless. Only a committed attack deals damage.

| Moment           | What the player sees and hears                                                                                                    | What the player can do                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Warning          | Slime squashes over a dotted ring, bat folds wings beside a dashed lane, Bram stamps beside broad stripes. Distinct cue for each. | Allow roughly 650 ms for common attacks and 1 s for Bram. Lock aim before impact.               |
| Swing connects   | Brief white outline, impact spark, solid thump, health bar drains with a trailing segment. A miss only swishes.                   | Queue the next swing in the last 120 ms of recovery. Hold to repeat.                            |
| Successful dodge | Short afterimage and soft chime when danger passes through. Dodge icon refills clockwise.                                         | About 200 ms of protection, 800 ms cooldown. No directional input means dodge away from danger. |
| Player hit       | One heart cracks, a wedge points at the source, short recoil and low sound. Pulsing outline during 900 ms grace.                  | Recover control quickly. A lingering hazard cannot drain all hearts in one overlap.             |
| Stagger or clear | Stars and a broken meter signal stagger. Bay lights, remaining parcel count and a bell mark a delivery.                           | Attack during recovery or move to the next bay. A cleared room stays quiet on the return trip.  |

Offer reduced motion, no flashes, independent sound controls and optional vibration where available. Always retain shapes,
health changes and timing cues when muted. Avoid screen shake by default. No damage from enemies outside the visible arena.

| Action              | Desktop                                                                    | Touch                                                                                                         |
| ------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Move and aim        | WASD or arrows. Mouse aims, keyboard alone uses facing and nearby targets. | Floating left stick. Highlight nearest target in the facing cone. Drag attack to override, release to strike. |
| Swing, dodge, pulse | Left click or J, Space, K                                                  | Large attack button, adjacent dodge and pulse. Movement remains active while pressing any action.             |
| Talk, use, heal     | E for labelled action, Q for tea                                           | Separate contextual prompt and tea button. No menu opens from attack.                                         |
| Map and pause       | M and Esc                                                                  | Tap map or pause at the top edge.                                                                             |

Keep touch targets at least 48 CSS px, clear of device cutouts. Landscape puts controls in the corners. Portrait reserves
a lower control strip and fits the active fight above it. Shorten visible encounters or adjust framing before shrinking cues.
Pause on lost focus, clear held inputs and resume deliberately. Never require hover, precise taps on enemies or three fingers.

## Art direction and scope

Inventory from the five Downloads archives linked in #507. The issue records purchase and prior attribution.
Confirm the shipped credits and distribution terms before importing. Archive names establish available subjects.
Frame alignment, facing directions and palette compatibility still need a visual pass.

| Archive                             | Planned use                                                                                                                                     |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| RPG - pixel asset pack.zip          | Primary grass, well, six stands, houses, two entrances, 13 NPCs, mimic, goblin, library, knight statues. Elf and mage can be festival visitors. |
| RPG Asset pack.rar                  | Directional knight, slime, bat and skeleton. Furnished inn and study, stairs, animated doors and traps.                                         |
| icon pack.zip                       | Bread, apple, tea, maps, books, equipment and quest rewards. Use icons alongside text.                                                          |
| wizard spritesheets.zip             | Wick and his spell warnings, fire walls and circles.                                                                                            |
| small monsters 1 - spritesheets.zip | Archer beast and ogre. Reserve the dog for an optional lost-pet errand.                                                                         |

Start with native-size sheets. Compare actual character footprints on the grass and stone tiles before mixing packs.
Keep larger side-facing enemies in horizontal lanes if needed. Use existing props and icon overlays for deliveries.
Budget separately for sound, music, floor warnings, the pocket map illustration and refreshed portal art.

## Implementation and verification

The existing `/dungeon-crawler` route hosts the campaign. Its Phaser scene, authored rooms, story, combat and
local checkpoint schema live under `libs/games/dungeon-crawler/gameplay/src/lib/market/`.

- Cover both Till resolutions, both library routes, all three unloading bays and both festival venues. Confirm shops return
  and their services work after reload.
- Check warning timing, hit immunity, defeat retries and repeated restarts. Change rooms and reload around each hand-in
  to check for duplicate rewards or lost progress.
- Play with keyboard, mouse and touch. Cover portrait, landscape, narrow desktop, lost focus, muted play and reduced motion.
- Verify the portal card and the existing route and host.

Multiplayer, procedural floors, additional playable classes and a second campaign are outside the first release.
