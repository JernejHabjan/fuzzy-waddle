import {
  HIGH_GROUND_THRESHOLD,
  TALL_HIGH_GROUND_BONUS_MULTIPLIER,
  TALL_HIGH_GROUND_THRESHOLD
} from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/high-ground-constants";
import { getPwActorDefinition } from "@fuzzy-waddle/probable-waffle-phaser/prefabs/definitions/actor-definitions";
import { DamageType, ObjectNames, ResourceType, StatusEffectType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { LearnMechanicArticle } from "../models/learn-models";

/**
 * Builds the core RTS Game Mechanics guide articles from live gameplay constants and actor definitions
 * so numbers stay synchronized with simulation rules.
 */
export function buildLearnMechanicsArticles(): readonly LearnMechanicArticle[] {
  const sandhold = getPwActorDefinition(ObjectNames.Sandhold, null);
  const olival = getPwActorDefinition(ObjectNames.Olival, null);
  const watchTower = getPwActorDefinition(ObjectNames.WatchTower, null);
  const tallStoneTower = getPwActorDefinition(ObjectNames.TallStoneTower, null);
  const moat = getPwActorDefinition(ObjectNames.Moat, null);
  const commonBoat = getPwActorDefinition(ObjectNames.CommonBoat, null);
  const spikeTrap = getPwActorDefinition(ObjectNames.SpikeTrap, null);
  const thinIceTrap = getPwActorDefinition(ObjectNames.ThinIcePiranhasTrap, null);

  const mainHallHousing = sandhold?.components?.housing?.housingCapacity ?? 8;
  const houseHousing = olival?.components?.housing?.housingCapacity ?? 8;
  const towerHeight = watchTower?.components?.navigable?.navigableHeight ?? 104;
  const tallTowerHeight = tallStoneTower?.components?.navigable?.navigableHeight ?? 220;
  const wallHeight = watchTower?.components?.navigable?.enterHeight ?? 64;
  const moatRefillSec = Math.round((moat?.components?.moat?.refillDurationMs ?? 6000) / 1000);
  const boatBaseCapacity = commonBoat?.components?.container?.capacity ?? 4;
  const boatEliteCapacity =
    getPwActorDefinition(ObjectNames.CommonBoat, 2)?.components?.container?.capacity ?? boatBaseCapacity;
  const boatCapacitySummary =
    boatEliteCapacity > boatBaseCapacity
      ? `${boatBaseCapacity} embarked units (up to ${boatEliteCapacity} at Lv 2)`
      : `Up to ${boatBaseCapacity} embarked units`;
  const refundPercent = Math.round((sandhold?.components?.productionCost?.refundFactor ?? 0.5) * 100);
  const spikeDamage = spikeTrap?.components?.trap?.damage ?? 0;
  const thinIceDamage = thinIceTrap?.components?.trap?.damage ?? 0;

  return [
    {
      id: "economy-resources",
      title: "Resources & Economy",
      category: "Economy",
      summary:
        "Four resources power your expansion: Wood, Stone, Minerals, and Food. Workers harvest nodes and return loads to the nearest compatible drop-off building.",
      keyFacts: [
        { label: "Core Resources", value: `${Object.values(ResourceType).map(capitalize).join(", ")}` },
        { label: "Main Hall Drop-off", value: "Accepts all 4 resources" },
        { label: "Cancellation Refund", value: `${refundPercent}% of spent resources` }
      ],
      details: [
        "Build specialized drop-off structures near distant deposits — Work Mills for Wood, Mining Camps for Stone & Minerals, and Granaries for Food — to cut worker travel time.",
        "Fields provide renewable food production when tended by workers near a Granary or main hall.",
        "Canceling queued production, construction, or research refunds a percentage of the upfront cost based on each definition's refund factor."
      ],
      relatedActorIds: [
        ObjectNames.Sandhold,
        ObjectNames.FrostForge,
        ObjectNames.WorkMill,
        ObjectNames.MiningCamp,
        ObjectNames.TivaraGranary,
        ObjectNames.SkaduweeGranary,
        ObjectNames.Field
      ]
    },
    {
      id: "housing-supply",
      title: "Housing & Population Supply",
      category: "Economy",
      summary:
        "Every trained unit consumes housing supply. Keep building supply structures ahead of production so your queues never stall.",
      keyFacts: [
        { label: "Main Hall Supply", value: `+${mainHallHousing} housing` },
        { label: "Supply Structure", value: `+${houseHousing} housing (Olival / Emberstone)` },
        { label: "Unit Supply Cost", value: "1 (infantry) to 3 (heavy beasts & siege)" }
      ],
      details: [
        "Standard workers, infantry, archers, casters, and flyers cost 1 housing each, while heavy creatures and siege engines cost 2–3 housing.",
        "Losing supply buildings reduces maximum capacity; protect Olivals and Emberstones behind walls or defensive towers.",
        "Main halls also contain a small garrison slot for sheltering units during early raids."
      ],
      relatedActorIds: [ObjectNames.Sandhold, ObjectNames.FrostForge, ObjectNames.Olival, ObjectNames.Emberstone]
    },
    {
      id: "combat-armor-damage",
      title: "Combat, Armor & Damage Types",
      category: "Combat",
      summary:
        "Armor acts as a protective pool that absorbs incoming hits before Health is reduced. Weapons differ by damage type, cooldown, range, minimum range, and anti-air reach.",
      keyFacts: [
        {
          label: "Damage Types",
          value: [DamageType.Physical, DamageType.Frost, DamageType.Fire, DamageType.Poison]
            .map((type) => DamageType[type])
            .join(", ")
        },
        { label: "Armor Rule", value: "Absorbs damage before HP is depleted" },
        { label: "Min Range", value: "Long-range units switch to weak close weapons inside deadzones" }
      ],
      details: [
        "Many ranged units carry a primary long-range weapon with a minimum range (2–3 tiles) and a weaker secondary weapon for point-blank defense. Push melee fighters inside that deadzone to shut them down.",
        "Only weapons marked Anti-Air can hit flying units. Pure melee armies and catapults cannot engage flyers without archer, caster, tower, or ballista support.",
        "Heavy siege weapons fire parabolic projectiles over obstacles and shred structural buildings with high single-hit damage."
      ],
      relatedActorIds: [
        ObjectNames.TivaraMacemanMale,
        ObjectNames.TivaraSlingshotFemale,
        ObjectNames.SkaduweeWarriorMale,
        ObjectNames.SkaduweeRangedFemale,
        ObjectNames.Catapult,
        ObjectNames.Ballista
      ]
    },
    {
      id: "high-ground-elevation",
      title: "High Ground & Wall Elevation",
      category: "Terrain & Tactics",
      summary:
        "Units positioned significantly higher than their targets gain bonus attack range based on their weapon's High Ground Range Bonus.",
      keyFacts: [
        { label: "Elevation Threshold", value: `${HIGH_GROUND_THRESHOLD} height units above target` },
        { label: "Tall Tower Tier", value: `${TALL_HIGH_GROUND_THRESHOLD}+ height units (${TALL_HIGH_GROUND_BONUS_MULTIPLIER}× range bonus)` },
        { label: "Wall / Watch / Tall Stone", value: `${wallHeight} / ${towerHeight} / ${tallTowerHeight} elevation units` }
      ],
      details: [
        `An attacker positioned at least ${HIGH_GROUND_THRESHOLD} elevation units above its target unlocks its weapon's high-ground range bonus (+1 to +2 tiles for most ranged and siege weapons).`,
        `Stationing units on a Tall Stone Tower or Tall Wooden Tower (${TALL_HIGH_GROUND_THRESHOLD}+ elevation units above ground) grants ${TALL_HIGH_GROUND_BONUS_MULTIPLIER}× the weapon's high-ground range bonus, trading structural durability for superior reach.`,
        "Build Stairs beside Wooden or Stone Walls and Towers so archers and casters can climb onto elevated walkways and command the battlefield.",
        "Holding hills, ridges, and fortified battlements lets ranged defenders strike approaching armies before enemy ranged units can fire back."
      ],
      relatedActorIds: [
        ObjectNames.WatchTower,
        ObjectNames.TallStoneTower,
        ObjectNames.WoodenTower,
        ObjectNames.TallWoodenTower,
        ObjectNames.Wall,
        ObjectNames.Stairs,
        ObjectNames.SkaduweeRangedFemale,
        ObjectNames.TivaraSlingshotFemale
      ]
    },
    {
      id: "spells-status-effects",
      title: "Abilities, Spells & Status Effects",
      category: "Abilities",
      summary:
        "Spellcasters and specialized units deploy active abilities — some innate, others unlocked through building research — applying crowd control, persistent zones, or healing.",
      keyFacts: [
        {
          label: "Status Effects",
          value: Object.values(StatusEffectType).map(capitalize).join(", ")
        },
        { label: "Autocast", value: "Spells support automatic or manual casting" },
        { label: "Research Unlocks", value: "Units can train before their spells are researched" }
      ],
      details: [
        "Stunned and Frozen targets cannot move, attack, or cast abilities; Slowed targets lose movement speed while still able to act.",
        "Burning and Poisoned apply periodic damage-over-time ticks, while Regenerating restores health over time inside zones or near totems.",
        "Researching a spell at Ank Guard, Infantry Inn, or Owlery immediately unlocks that ability for every eligible unit you already own."
      ],
      relatedActorIds: [
        ObjectNames.SkaduweeMagicianFemale,
        ObjectNames.TivaraSlingshotFemale,
        ObjectNames.ForestWendigo,
        ObjectNames.Banshee,
        ObjectNames.Medusa
      ]
    },
    {
      id: "fortifications-traps-moats",
      title: "Fortifications, Gates, Moats & Traps",
      category: "Defense",
      summary:
        "Combine layered walls, proximity-sensing gates, water moats with drawbridges, and concealed ground traps to shape enemy approaches.",
      keyFacts: [
        { label: "Moat Refill Time", value: `${moatRefillSec}s by ground units` },
        { label: "Spike Trap", value: spikeDamage > 0 ? `${spikeDamage} burst damage` : "Concealed single-use trap" },
        {
          label: "Thin Ice Trap",
          value: thinIceDamage > 0 ? `${thinIceDamage} damage (Skaduwee exclusive)` : "Skaduwee concealed trap"
        }
      ],
      details: [
        "Wooden and Stone Gates open for allies, close automatically when enemies approach, and can also be toggled manually.",
        "Moats are drag-placed defensive trenches filled with shallow water that block ground units (but cannot host ships or docks). Ground units can right-click a moat tile to dig and refill it back into passable land.",
        "Attach a Drawbridge to a Stone Gate so friendly armies cross your moat seamlessly while sealing the gap whenever the gate closes.",
        "Traps spring when enemy ground units step on them and disappear 2.5 seconds later. Thin Ice traps also melt after 2 seconds without snow or ice.",
        "The Tivara Cursed Banshee and Skaduwee Umbramancer can cast Reveal Traps to detect enemy traps in an area for 8 seconds while their team has sight there."
      ],
      relatedActorIds: [
        ObjectNames.Wall,
        ObjectNames.StoneGate,
        ObjectNames.Drawbridge,
        ObjectNames.Moat,
        ObjectNames.SpikeTrap,
        ObjectNames.ThinIcePiranhasTrap
      ]
    },
    {
      id: "naval-transport",
      title: "Naval Warfare & Unit Transports",
      category: "Naval",
      summary:
        "Coastal Docks build both Transport Boats and armed Warships, opening water flanks, island expansions, and shoreline bombardments.",
      keyFacts: [
        { label: "Dock Placement", value: "Coastal shoreline (land + water)" },
        { label: "Transport Capacity", value: boatCapacitySummary },
        { label: "Naval Upgrades", value: "Elite Boat & Fire Arrow Volley at Dock" }
      ],
      details: [
        "Docks must be placed on coastal tiles bridging land and navigable water (dug defensive moats do not count as deep water).",
        "Embark ground units into Common Boats to cross rivers or raid unprotected backlines, then unload onto enemy shores.",
        "Researching Viking Boat Elite upgrades warships from standard volleys to Fire Volley salvos with higher durability."
      ],
      relatedActorIds: [
        ObjectNames.TivaraDock,
        ObjectNames.SkaduweeDock,
        ObjectNames.CommonBoat,
        ObjectNames.VikingBoat
      ]
    },
    {
      id: "unit-ranks-upgrades",
      title: "Unit Ranks & Tech Progression",
      category: "Progression",
      summary:
        "Core faction units, siege engines, and ships can be upgraded to Elite (Level 2) and Master (Level 3) ranks, improving health, damage, range, and attack speed globally.",
      keyFacts: [
        { label: "Infantry Ranks", value: "Level 1 -> Level 2 (Elite) -> Level 3 (Master)" },
        { label: "Siege & Naval Ranks", value: "Level 1 -> Level 2 (Elite)" },
        { label: "Global Effect", value: "Applies to all existing and future units" }
      ],
      details: [
        "Level 3 Master research requires completing the corresponding Level 2 Elite upgrade first.",
        "Each rank upgrade increases stats according to the unit's level override table — use the Level 1 / 2 / 3 toggle in any Unit Inspector card to inspect exact stat scaling.",
        "Tech buildings enforce prerequisite chains (both AND and OR conditions) so advancing to advanced casters, flyers, and siege engines requires establishing earlier military infrastructure."
      ],
      relatedActorIds: [
        ObjectNames.Sandhold,
        ObjectNames.FrostForge,
        ObjectNames.AnkGuard,
        ObjectNames.InfantryInn,
        ObjectNames.TivaraSiegeWorkshop,
        ObjectNames.SkaduweeSiegeWorkshop
      ]
    }
  ];
}

function capitalize(value: string): string {
  return value.length > 0 ? value[0]!.toUpperCase() + value.slice(1) : value;
}
