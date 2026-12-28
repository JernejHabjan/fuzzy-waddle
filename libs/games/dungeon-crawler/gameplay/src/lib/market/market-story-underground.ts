import { statueDirections } from "./market-library";
import { flag } from "./market-room-design";
import { addMarketFlag } from "./market-save";
import type { MarketStoryHandler } from "./market-story-opening";
import type { MarketStoryContext } from "./market-story-types";

export const enemyTells = [
  "Slime • A dotted circle marks the landing. Swing after it lands.",
  "Bat • Folded wings and a dashed lane mark the dive. Step aside or take cover.",
  "Archer • Dashed lines mark the shot. Use the stone knights for cover.",
  "Lizard • Hops between pillars before lunging along a lane. Strike while it rests.",
  "Faune • Kites around cover and throws knives down dashed lanes. Use vault pillars as shields.",
  "Bram • Two stamps, then a striped charge lane. Bait a charge into a bay or stagger him.",
  "Wick • A marked gap breaks the fire wall. The fire circle targets where you were standing."
] as const;

function dot(ctx: MarketStoryContext): void {
  const { save, say, changed } = ctx;
  if (flag(save, "dot-help")) {
    say("Dot", enemyTells);
    return;
  }
  if (flag(save, "bookmark") || flag(save, "pressed-flower")) {
    const gift = flag(save, "bookmark") ? "bookmark" : "pressed flower";
    say(
      "Dot",
      [`A ${gift}! I’ll copy my field notes into your pocket map.`],
      [
        {
          label: `Give the ${gift}`,
          effect: "Get enemy warning notes and ask Dot to read them aloud.",
          run: () => {
            addMarketFlag(save, "dot-help");
            changed();
            say("Dot", enemyTells);
          }
        }
      ]
    );
    return;
  }
  say("Dot", [
    "I have been waiting eighty years for someone to return this. You’ve still got a week.",
    "My bookmark opens the quiet side door. The gallery is shorter if you can get past the archer."
  ]);
}

function inviteDot(ctx: MarketStoryContext): void {
  ctx.say(
    "Dot",
    ["I make an excellent neighbour. I never borrow sugar and I never creak at night. Usually."],
    [
      {
        label: "Invite Dot upstairs",
        effect: "Dot moves to the restored book stall.",
        run: () => {
          addMarketFlag(ctx.save, "dot-invited");
          ctx.changed();
          dot(ctx);
        }
      }
    ]
  );
}

function turnStatue(ctx: MarketStoryContext, index: 0 | 1 | 2): void {
  const { save, say, changed } = ctx;
  save.statues[index] = (save.statues[index] + 1) % 4;
  const correct = save.statues[index] === statueDirections[index];
  if (!correct && !save.doors.includes("registry-bat")) {
    save.doors.push("registry-bat");
    changed();
    ctx.refreshEncounter();
    say("Registry knight", ["A bat wakes above the shelf. The floor arrow shows the bookcase this knight guards."]);
    return;
  }
  changed();
}

function registry(ctx: MarketStoryContext): void {
  const { save, say, changed } = ctx;
  if (flag(save, "poster")) {
    say("Registry", [
      "Delivery address: Dispatch Hall, below the Wishing Well. The north door opens onto Mushroom Common."
    ]);
    return;
  }
  if (!save.statues.every((direction, index) => direction === statueDirections[index])) {
    say("Registry", [
      "Turn each knight to match the arrow in its ring. They guard the shelves to the north, west and east."
    ]);
    return;
  }
  say(
    "Registry",
    [
      "Bea’s festival poster: “Free delivery to every address, above or below.”",
      "Wick took the promise literally. The registry gives his address at the Wishing Well."
    ],
    [
      {
        label: "Take the poster and address",
        effect: "Restore the books, open the Common and learn a pulse that interrupts attacks.",
        run: () => {
          save.chapter = "dispatch";
          addMarketFlag(save, "poster");
          addMarketFlag(save, "gate-open");
          changed();
          ctx.restock();
          inviteDot(ctx);
        }
      }
    ]
  );
}

function wick(ctx: MarketStoryContext): void {
  const { save, say, changed } = ctx;
  if (save.choices.wick) {
    say("Wick", [
      save.choices.wick === "loaf"
        ? "One loaf, one address. I practise on the tea round."
        : "I taught the stalls the route home. We’re working on timing."
    ]);
    return;
  }
  say(
    "Wick",
    [
      "Oh! Free delivery was an invitation. I thought it meant everyone wanted a whole shop.",
      "Bram’s overloaded. Help him put those parcels down before the floor gives way."
    ],
    [
      {
        label: "One loaf at a time",
        effect: "Wick delivers a single loaf at the festival.",
        run: () => {
          save.choices.wick = "loaf";
          changed();
        }
      },
      {
        label: "Teach the shops to walk home",
        effect: "Wick demonstrates with a whole stall at the festival.",
        run: () => {
          save.choices.wick = "walking-shops";
          changed();
        }
      }
    ]
  );
}

function festivalVenue(ctx: MarketStoryContext): void {
  const { save, say, changed } = ctx;
  const hostAt = (venue: "common" | "guest-tables") => () => {
    save.chapter = "festival";
    save.choices.venue = venue;
    addMarketFlag(save, "parcels");
    changed();
    ctx.restock();
    say("Bram", [
      venue === "common"
        ? "Upstairs it is. I’ll take the picnic plates up to the Common."
        : "Downstairs it is. I’ll set the guest tables."
    ]);
  };
  say(
    "Bram",
    [
      "I’d love some tea. Is porter a real job?",
      "You bring the parcel stall back. I’ll carry the first festival delivery."
    ],
    [
      {
        label: "Mushroom Common",
        effect: "Invite the underground neighbours to a picnic upstairs.",
        run: hostAt("common")
      },
      {
        label: "Underground guest tables",
        effect: "Bring the villagers downstairs for the festival.",
        run: hostAt("guest-tables")
      }
    ]
  );
}

function festival(ctx: MarketStoryContext): void {
  const { save, say, changed } = ctx;
  if (!save.choices.wick) {
    wick(ctx);
    return;
  }
  if (!flag(save, "festival-first-delivery")) {
    const stall = save.choices.wick === "walking-shops";
    addMarketFlag(save, "festival-first-delivery");
    if (stall) addMarketFlag(save, "festival-stall");
    changed();
    say("The first delivery", [
      stall
        ? "Wick delivers an entire stall. It bows, sneezes and vanishes again."
        : "Wick delivers exactly one loaf. Bram sets it down and everyone applauds.",
      "Above or below, there’s room at the table."
    ]);
    return;
  }
  say("Porter’s Picnic", [
    save.choices.venue === "common"
      ? "The underground neighbours have taken over the Common in the best possible way."
      : "The villagers brought their good dishes below ground. Someone has put flowers in a lantern."
  ]);
}

export const undergroundStory: Record<string, MarketStoryHandler> = {
  dot,
  "dot-up": dot,
  "dot-registry": inviteDot,
  "library-rules": (ctx) =>
    ctx.say("Library rules", ["Return borrowed books, rotate guardians gently, and use your indoor dodge."]),
  "gallery-reminder": (ctx) => ctx.say("Gallery sign", ["Watch the archer’s dashed firing lanes. Stone stops arrows."]),
  "stacks-help": (ctx) => ctx.say("Shelf labels", ["Archives: top shelves. Bookmarks: beside Dot’s reading table."]),
  bookmark: (ctx) => {
    addMarketFlag(ctx.save, "bookmark");
    ctx.changed();
    ctx.say("Dot’s bookmark", ["It has a small brass spine that fits the registry side door."]);
  },
  "statue-0": (ctx) => turnStatue(ctx, 0),
  "statue-1": (ctx) => turnStatue(ctx, 1),
  "statue-2": (ctx) => turnStatue(ctx, 2),
  "registry-book": registry,
  "landing-note": (ctx) =>
    ctx.say("Well delivery address", ["Dispatch Hall via the underground square. Visitor tables on the left."]),
  "dispatch-orders": (ctx) =>
    ctx.say("Dispatch manifest", ["One loaf. Three whole shops. Someone added a box around the wrong word."]),
  "festival-cache": (ctx) => {
    addMarketFlag(ctx.save, "festival-decor");
    ctx.changed();
    ctx.say("Decorations found", ["Bunting with a smiling mushroom on each flag."]);
  },
  wick,
  "wick-up": wick,
  "wick-down": wick,
  "bram-rest": (ctx) => {
    if (!ctx.save.choices.venue) festivalVenue(ctx);
    else ctx.say("Bram", ["Three parcels down. Two cups of tea later, I’d do it again."]);
  },
  "bram-practice": (ctx) =>
    ctx.say(
      "Bram",
      ["I’m practising with plates on the Common. Run a delivery drill with me?"],
      [
        {
          label: "Play the unloading drill",
          effect: "Practice three unloads with fresh supplies. Your story checkpoint stays put.",
          run: ctx.practice
        }
      ]
    ),
  "festival-up": festival,
  "festival-down": festival,
  "festival-bea": (ctx) => ctx.say("Bea", ["I baked for both addresses this time."]),
  "festival-clover": (ctx) => ctx.say("Clover", ["They have their own flowers down here. Look at that little cap."])
};
