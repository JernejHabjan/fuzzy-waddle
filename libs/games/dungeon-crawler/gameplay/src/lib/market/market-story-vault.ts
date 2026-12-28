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
      flag(save, "faune-duel-won")
        ? "Faune told me you outran her blades. That night-shift pin suits you."
        : "Your tuned pulse is ready sooner—and Faune’s waiting at the well landing. Says the former porter owes you a proper test."
    ]);
    return;
  }
  if (flag(save, "vault-heart")) {
    addMarketFlag(save, "vault-reward");
    restock();
    changed();
    say("Wick", [
      "Rook gets the lamp heart back. It’ll keep the lower streets lit from now on.",
      "I caught a spark for your pulse—and Faune’s waiting at the well landing. Says the former porter owes you a proper test."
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
            "Take the northwest stairs. Calm Faune’s spooked lizards down there, then relight both lamps to unseal the chest.",
            "Rook knows where the old survey crew set the lamps. He’s at the tables."
          ]);
        }
      }
    ]
  );
}

function fauneScout(ctx: MarketStoryContext): void {
  const { save, say } = ctx;
  if (flag(save, "faune-duel-won")) {
    say(
      "Faune",
      [
        "Still got the quickest feet in Glasswick. That night-shift pin looks right at home on you.",
        "My cellar-lizards are itching for another lap whenever you want a rematch."
      ],
      [
        {
          label: "Spar with Faune again",
          effect: "Replay the night-shift trial in the lit vault with fresh supplies.",
          run: ctx.fauneDuel
        }
      ]
    );
    return;
  }
  if (flag(save, "vault-reward")) {
    say(
      "Faune",
      [
        "Lamps are glowing, lizards are back at heel, and you didn’t even dent my old helmet policy.",
        "Before I hand over my night-shift pin, test yourself: blunted knives, lit vault, lizards backing me up."
      ],
      [
        {
          label: "Accept Faune’s trial",
          effect: "Spar with Faune and her lizards in the lit vault. Your story checkpoint stays put.",
          run: ctx.fauneDuel
        }
      ]
    );
    return;
  }
  if (flag(save, "vault-commission")) {
    say("Faune", [
      "Don’t worry about roughing up my green lizards—they’re bouncy little brutes.",
      "They only bolted because the lamps went out. Herd them off and light both lamps so they settle down."
    ]);
    return;
  }
  say("Faune", [
    "You’re wearing my old helmet rule, kid. Falling apples drove me to the night shift down here.",
    "My cellar-lizards bolted into the vault when Wick’s spell snuffed the lamps. He has the key on the left side of the square."
  ]);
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
  "landing-scout": fauneScout,
  "below-skeleton": ({ save, say }) =>
    say(
      "Rook",
      flag(save, "vault-reward")
        ? [
            "The lamps are burning again. I can finally finish the ledger without holding a candle in my teeth.",
            flag(save, "faune-duel-won")
              ? "Faune’s still grinning about that trial. Said you kept pace with every last lizard."
              : "Faune’s been testing blunted practice knives by the well landing—she seems eager to spar."
          ]
        : [
            "I tended the street lamps before Wick’s spell. When the shops landed, Faune’s green lizards bounced right into the dark.",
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
          say(`${side} lamp`, ["Something in the vault keeps smothering the wick. Calm the lizards first."]);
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
