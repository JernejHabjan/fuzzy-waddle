import { flag } from "./market-room-design";
import { addMarketFlag, type MarketFlag } from "./market-save";
import type { MarketStoryHandler } from "./market-story-opening";
import type { MarketOption, MarketStoryContext } from "./market-story-types";

const storyTitles: Partial<Record<MarketFlag, string>> = {
  recipe: "Spiced apple buns",
  "wood-cache": "Mint tea recipe",
  "festival-decor": "Festival bunting",
  "vault-reward": "Wick’s tuned pulse",
  "faune-duel-won": "Faune’s night-shift pin",
  "bram-medal": "Bram’s picnic ribbon"
};
const refreshments = (ctx: MarketStoryContext, name: string) => {
  ctx.restock();
  ctx.say(name, ["Your tea is topped up for the road."]);
};

function chooseCharms(ctx: MarketStoryContext): void {
  const { save, say, changed } = ctx;
  if (!save.choices.charm) {
    say("Study desk", ["A place for your charms. Bea may have one when the bakery is back."]);
    return;
  }
  say(
    "Study desk",
    [save.choices.charm === "swing" ? "Wide-swing charm equipped." : "Quick-step charm equipped."],
    [
      {
        label: "Wide-swing charm",
        effect: "Hit in a wider arc.",
        run: () => {
          save.choices.charm = "swing";
          changed();
        }
      },
      {
        label: "Quick-step charm",
        effect: "Recover from dodges sooner.",
        run: () => {
          save.choices.charm = "dodge";
          changed();
        }
      }
    ]
  );
}

function tillService(ctx: MarketStoryContext): void {
  const { save, say, changed } = ctx;
  if (save.choices.tillJob) {
    if (save.choices.tillJob === "lost-property") {
      const clue = !flag(save, "recipe")
        ? "Spices. A cupboard. A chest that is definitely not me."
        : !flag(save, "wood-cache")
          ? "Signwood mushrooms grow in a line. Follow it to the last chest."
          : !flag(save, "festival-decor")
            ? "There’s a crate of bunting by the underground guest tables."
            : "Every chest accounted for. Even me.";
      say("Till’s lost property", [clue]);
      return;
    }
    const special = save.chapter === "library" ? "dessert-a" : save.chapter === "dispatch" ? "dessert-b" : "dessert-c";
    if (flag(save, special)) {
      say("Till’s tip jar", ["Today’s special has already been served. Let’s see what you bring back next trip."]);
      return;
    }
    addMarketFlag(save, special);
    changed();
    refreshments(ctx, "Till’s daily special");
    return;
  }
  say(
    "Till",
    [
      save.choices.till === "fed"
        ? "Thank you for the sample. I’d like to earn my keep."
        : "I brought a bill for dentistry. Happy to work off the rest."
    ],
    [
      {
        label: "Guard the tips",
        effect: "Till provides a daily special after each outing.",
        run: () => {
          save.choices.tillJob = "tips";
          changed();
          tillService(ctx);
        }
      },
      {
        label: "Run lost property",
        effect: "Till points out the next unopened hidden chest.",
        run: () => {
          save.choices.tillJob = "lost-property";
          changed();
          tillService(ctx);
        }
      }
    ]
  );
}

function nib(ctx: MarketStoryContext): void {
  const { save, say, changed } = ctx;
  if (save.choices.nib) {
    if (save.choices.nib === "signs") say("Nib", ["Straight signs, as ordered. I’ve marked the shortcut on your map."]);
    else refreshments(ctx, "Nib’s woodland tea stand");
    return;
  }
  say(
    "Nib",
    ["I turned the signs to send customers by my tea. It worked on three squirrels."],
    [
      {
        label: "Straighten the signs",
        effect: "Reveal the route and the Common shortcut on your map.",
        run: () => {
          save.choices.nib = "signs";
          changed();
        }
      },
      {
        label: "Draw a proper advert",
        effect: "Open Nib’s woodland tea stand with free refills.",
        run: () => {
          save.choices.nib = "advert";
          changed();
        }
      }
    ]
  );
}

const friends = [
  ["Bea", "snack-bea", "I’ll send down an extra heel of bread with the next batch."],
  ["Dot", "snack-dot", "Consider this your receipt. It’s due back in eighty years."],
  ["Till", "snack-till", "I saved the toothpick. It’s a keepsake."],
  ["Wick", "snack-wick", "The spell sent exactly one snack. I wrote down how."]
] as const;

function parcels(ctx: MarketStoryContext): void {
  const options = friends.map(
    ([name, key, reply]): MarketOption => ({
      label: name,
      effect: flag(ctx.save, key) ? "Read the saved reply." : "Send a snack and wait for an immediate reply.",
      run: () => {
        addMarketFlag(ctx.save, key);
        ctx.changed();
        ctx.say(name, [reply]);
      }
    })
  );
  ctx.say("Parcel counter", ["Who should get a snack?"], options);
}

export const villageStory: Record<string, MarketStoryHandler> = {
  produce: (ctx) =>
    ctx.say("Fern", [
      ctx.save.chapter === "festival"
        ? "I counted six stalls at breakfast. It’s good to count six again."
        : "If the well wants cabbages, it can send someone with a basket."
    ]),
  flowers: (ctx) => ctx.say("Clover", ["I planted outlines around the missing stalls. Now they know where home is."]),
  "porch-mill": (ctx) => ctx.say("Miller", ["The pale trail leads to Flour Lane, around the west barrels."]),
  "porch-post": (ctx) =>
    ctx.say("Postkeeper", ["Deliveries can go downstairs. The tricky part is getting a signature."]),
  "wood-west": (ctx) =>
    ctx.say("West sign", [
      ctx.save.choices.nib
        ? "East Gate ahead. The book emblems show the way."
        : "East Gate: up, right, and somehow back where you started."
    ]),
  "wood-centre": (ctx) =>
    ctx.say("Fork sign", [
      ctx.save.choices.nib ? "Follow the mushrooms to the end of the detour." : "Tea this way. Also that way."
    ]),
  "wood-east": (ctx) => ctx.say("East sign", ["Books mark the East Gate. Mushroom caps mark something else."]),
  "wood-cache": (ctx) => {
    addMarketFlag(ctx.save, "wood-cache");
    ctx.changed();
    ctx.say("Recipe found", ["Signwood mint tea. The study keeps track of your finds."]);
  },
  "west-shortcut": (ctx) =>
    ctx.say("Common gate", ["The passage opens from the inside. There’s another way through the library."]),
  "common-flower": (ctx) => {
    addMarketFlag(ctx.save, "pressed-flower");
    ctx.changed();
    ctx.say("Pressed flower", ["A small flower between two beech leaves. Dot might like it."]);
  },
  charms: chooseCharms,
  collections: ({ save, say }) => {
    const titles = save.flags.flatMap((key) => (storyTitles[key] ? [storyTitles[key]] : []));
    say("Study collection", titles.length ? titles : ["Recipes and festival decorations from hidden chests go here."]);
  },
  nib,
  "till-up": tillService,
  "parcel-counter": parcels,
  tea: (ctx) => refreshments(ctx, "Market tea counter"),
  "woods-tea": (ctx) => refreshments(ctx, "Nib’s woodland tea stand"),
  "below-vendor": (ctx) => refreshments(ctx, "Underground tea counter"),
  "below-supplies": (ctx) => refreshments(ctx, "Underground checkpoint"),
  "landing-checkpoint": (ctx) => refreshments(ctx, "Well landing checkpoint")
};
