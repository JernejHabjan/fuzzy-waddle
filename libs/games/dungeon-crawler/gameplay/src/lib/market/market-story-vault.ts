import { flag } from "./market-room-design";
import { addMarketFlag } from "./market-save";
import type { MarketStoryHandler } from "./market-story-opening";
import type { MarketStoryContext } from "./market-story-types";
import { vaultLamps } from "./market-vault";

function wickVault(ctx: MarketStoryContext): void {
  const { save, say, changed, restock } = ctx;
  if (flag(save, "vault-reward")) {
    say("Wick", [
      "Hear that hum under the floor? Rook has the street lamps running again.",
      "Your tuned pulse is ready sooner between casts."
    ]);
    return;
  }
  if (flag(save, "vault-heart")) {
    addMarketFlag(save, "vault-reward");
    restock();
    changed();
    say("Wick", [
      "Rook gets the lamp heart back. It’ll keep the lower streets lit from now on.",
      "I caught a spark for your pulse. It now recharges faster between casts."
    ]);
    return;
  }
  if (flag(save, "vault-commission")) {
    say("Wick", ["The northwest stairs lead to the vault. Ask Rook about the two lamps if you get turned around."]);
    return;
  }
  say(
    "Wick",
    [
      "I borrowed the vault’s lamp heart to power my delivery spell. When the shops came down, it snapped right back into its chest.",
      "Rook kept spare lamps, but I owe him the heart. Help me get it back? I can use a spark to tune your pulse."
    ],
    [
      {
        label: "Help relight the vault",
        effect: "Take the vault key and refill your tea for the trip.",
        run: () => {
          addMarketFlag(save, "vault-commission");
          restock();
          changed();
          say("Wick", [
            "Take the northwest stairs. Clear whatever woke up down there, then relight both lamps to unseal the chest.",
            "Rook knows where the old survey crew set the lamps. He’s at the tables."
          ]);
        }
      }
    ]
  );
}

function claimHeart({ save, say, changed }: MarketStoryContext): void {
  if (flag(save, "vault-heart")) return;
  if (!vaultLamps.every(({ lit }) => flag(save, lit))) {
    say("Lamp chest", ["Two cold sockets flank the latch. Relight both lamps to break the seal."]);
    return;
  }
  addMarketFlag(save, "vault-heart");
  changed();
  say("Lamp chest", ["You recover the warm lamp heart. Take it back to Wick in the underground square."]);
}

export const vaultStory: Record<string, MarketStoryHandler> = {
  "wick-vault": wickVault,
  "landing-scout": ({ save, say }) =>
    say(
      "Faune",
      flag(save, "vault-reward")
        ? ["The old vault's lamps are glowing again. I can finally see what I've been tripping over."]
        : ["I saw green lizards by the old vault. Wick keeps the key. You'll find him on the left side of the square."]
    ),
  "below-skeleton": ({ save, say }) =>
    say(
      "Rook",
      flag(save, "vault-reward")
        ? ["The lamps are burning again. I can finally finish the ledger without holding a candle in my teeth."]
        : [
            "I tended the street lamps before Wick’s spell. When the shops landed, I counted every window by candlelight.",
            "In the vault, follow the west wall to the first lamp. The other’s tucked behind a short stone column on the east side."
          ]
    ),
  "vault-heart": claimHeart,
  ...Object.fromEntries(
    vaultLamps.map(({ side, lit }): [string, MarketStoryHandler] => [
      lit,
      ({ save, say, changed }) => {
        if (flag(save, lit)) return;
        if (!flag(save, "vault-cleared")) {
          say(`${side} lamp`, ["Something in the vault keeps smothering the wick. Drive the monsters off first."]);
          return;
        }
        addMarketFlag(save, lit);
        changed();
        const both = vaultLamps.every((lamp) => flag(save, lamp.lit));
        say(`${side} lamp`, [
          both ? "Both lamps are lit. You hear the chest latch click." : "One lamp is lit. Find the other."
        ]);
      }
    ])
  )
};
