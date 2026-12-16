import { flag } from "./market-room-design";
import { addMarketFlag, type MarketFlag } from "./market-save";
import type { MarketStoryContext } from "./market-story-types";

export type MarketStoryHandler = (ctx: MarketStoryContext) => void;

const mealFlag = (ctx: MarketStoryContext): MarketFlag =>
  ctx.save.chapter === "pantry" ? "bakery-meal-a" : ctx.save.chapter === "library" ? "bakery-meal-b" : "bakery-meal-c";

export function bakery(ctx: MarketStoryContext): void {
  const { save, say, changed } = ctx;
  if (save.chapter === "breakfast") {
    say(
      "Bea",
      [
        "Will you take a loaf to the well? Whoever lives there has paid in exact change.",
        "Follow the flowers. Oh, and good choice of helmet."
      ],
      [
        {
          label: "Take the loaf",
          effect: "Carry Bea’s first delivery to the well.",
          run: () => {
            save.chapter = "deliver";
            changed();
          }
        }
      ]
    );
    return;
  }
  if (save.chapter === "deliver") {
    say("Bea", ["Follow the flowers to the well. I’ll dry the counter while you’re gone."]);
    return;
  }
  if (save.chapter === "inspect" || save.chapter === "chase") {
    say("Bea", ["My counter has vanished. I still have the price sign.", "See if that flour trail goes anywhere."]);
    return;
  }
  if (save.chapter === "pantry" && save.doors.includes("receipt-taken")) {
    say(
      "Bea",
      [
        "That’s my receipt. The order number matches the sign!",
        "My stall is back. Found a library pass in a returned book, too."
      ],
      [
        {
          label: "Return the receipt",
          effect: "Reopen the bakery, unlock East Gate, and get a choice of charms.",
          run: () => {
            save.chapter = "library";
            save.choices.charm ??= "swing";
            changed();
            ctx.restock();
          }
        }
      ]
    );
    return;
  }
  if (save.chapter === "festival") {
    say(
      "Bea",
      ["Put porter on your next business card. And take lunch, for goodness’ sake."],
      [{ label: "Refill supplies", effect: "Restore hearts and both tea sips.", run: ctx.restock }]
    );
    return;
  }
  const changeMeal = (meal: "apple-bread" | "pepper-toast") => () => {
    save.choices.snack = meal;
    addMarketFlag(save, mealFlag(ctx));
    changed();
    ctx.snack();
  };
  const current = flag(save, mealFlag(ctx))
    ? save.choices.snack === "apple-bread"
      ? "Apple bread is on the counter."
      : "Pepper toast is on the counter."
    : save.chapter === "pantry"
      ? "I saved lunch when the stall went down."
      : "One for the road, Pip. Which shall it be?";
  say(
    "Bea",
    [current],
    [
      { label: "Apple bread", effect: "An extra heart for this outing.", run: changeMeal("apple-bread") },
      { label: "Pepper toast", effect: "A stronger first swing after a dodge.", run: changeMeal("pepper-toast") }
    ]
  );
}

export const openingStory: Record<string, MarketStoryHandler> = {
  bea: bakery,
  bed: (ctx) => {
    ctx.restock();
    ctx.say("Glasswick Inn", [
      ctx.save.chapter === "breakfast"
        ? "First day as market porter. Bea’s bakery is just up the path."
        : "You replenish your hearts and tea."
    ]);
  },
  breakfast: (ctx) => ctx.say("Breakfast note", ["Pip, bring your helmet and meet me at the bakery. — Bea"]),
  well: (ctx) => {
    const { save, say, changed } = ctx;
    if (save.chapter === "deliver") {
      say(
        "The Wishing Well",
        ["The bread goes down. A receipt flutters up.", "“Lovely. Now send the whole bakery.”"],
        [
          {
            label: "Read the receipt",
            effect: "Take the pocket map and mark the market square.",
            run: () => {
              save.chapter = "inspect";
              changed();
              say("Bea", [
                "Three stalls vanish in floury puffs. The well burps.",
                "I’ve still got the price sign. See where the flour goes!"
              ]);
            }
          }
        ]
      );
      return;
    }
    if (save.chapter === "dispatch" || save.chapter === "festival") {
      say(
        "The Wishing Well",
        [
          save.chapter === "dispatch"
            ? "The registry’s address makes the stones slide apart."
            : "The bucket bears a new sign: Local deliveries welcome."
        ],
        [
          { label: "Descend", effect: "Take the stairs to the well landing.", run: ctx.enterWell },
          { label: "Refill supplies", effect: "Restore hearts and both tea sips.", run: ctx.restock }
        ]
      );
      return;
    }
    say(
      "The Wishing Well",
      [save.chapter === "breakfast" ? "Something far below rattles the bucket." : "The well gives you fresh tea."],
      [
        {
          label: "Refill supplies",
          effect: "Restore hearts and both tea sips.",
          run: ctx.restock
        }
      ]
    );
  },
  "bare-patch": (ctx) => {
    ctx.save.chapter = "chase";
    ctx.changed();
    ctx.say("Flour trail", [
      "Pale specks head west. That hopping bag has a slime underneath.",
      "Follow it to the cellar, or use the apple at the roadside basket."
    ]);
  },
  "apple-basket": (ctx) => {
    addMarketFlag(ctx.save, "apple");
    ctx.changed();
    if (ctx.save.chapter !== "chase") {
      ctx.say("Roadside basket", ["Help yourself. Apples come down faster than you think."]);
      return;
    }
    ctx.say(
      "Roadside basket",
      ["The slime perks up at the smell of apple."],
      [
        {
          label: "Set out an apple",
          effect: "Lure the slime away from the flour bag.",
          run: () => {
            addMarketFlag(ctx.save, "lure");
            addMarketFlag(ctx.save, "flour");
            ctx.save.chapter = "pantry";
            ctx.changed();
            ctx.say("Flour Lane", ["It swaps the flour for the apple. The cellar entrance is clear."]);
          }
        }
      ]
    );
  },
  "flour-slime": (ctx) => {
    addMarketFlag(ctx.save, "flour");
    ctx.save.chapter = "pantry";
    ctx.changed();
    ctx.say("Flour Lane", [
      "The slime slips through the cellar hatch. Its flour bag stays behind.",
      "You can take the cellar steps or enter through the Old Steps to the north."
    ]);
  },
  "pantry-note": (ctx) =>
    ctx.say("Pantry notice", [
      "A dotted landing ring marks a slime’s jump. Dodge out of the ring, then swing while it rests."
    ]),
  "spice-cupboard": (ctx) => {
    addMarketFlag(ctx.save, "spice-door");
    ctx.changed();
    ctx.say("Spice cupboard", ["Behind the pepper jars, a brass latch opens the passage to checkout."]);
  },
  "spice-cache": (ctx) => {
    addMarketFlag(ctx.save, "recipe");
    ctx.changed();
    ctx.say("Recipe found", ["Spiced apple buns. The study keeps track of your finds."]);
  },
  queue: (ctx) => ctx.say("Patient customer", ["I’m only waiting for my change. I know where my afternoon went."]),
  sample: (ctx) => {
    addMarketFlag(ctx.save, "sample");
    ctx.changed();
    ctx.say("Counter sample", ["A bread cube with a little toothpick. Free, and safe for most chests."]);
  },
  till: (ctx) => {
    const feed = {
      label: "Feed Till",
      effect: "Get the bakery receipt and bring Till upstairs with Bea.",
      run: () => {
        ctx.save.choices.till = "fed";
        addMarketFlag(ctx.save, "receipt");
        ctx.changed();
        ctx.say("Till", ["Achoo! I thought that receipt was the sample."]);
      }
    };
    const barrels = {
      label: "Offer a sturdier snack",
      effect: "Bait two lunges into the marked barrels to free the receipt.",
      run: () => {
        addMarketFlag(ctx.save, "mimic-active");
        ctx.changed();
        ctx.refreshEncounter();
      }
    };
    ctx.say(
      "Till",
      ["Achoo! Do you have anything that isn’t paper?"],
      flag(ctx.save, "sample") ? [feed, barrels] : [barrels]
    );
  },
  receipt: (ctx) => {
    if (!ctx.save.doors.includes("receipt-taken")) ctx.save.doors.push("receipt-taken");
    ctx.changed();
    ctx.say("Bakery receipt", ["Paid in exact change. Take the lift to Flour Lane and bring this to Bea."]);
  }
};
