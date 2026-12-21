import { Injectable } from "@angular/core";
import {
  AOTA_CAMPAIGN_CATALOG,
  AOTA_CAMPAIGN_CONTENT_REGISTRY,
  AOTA_CAMPAIGN_PROGRESSION_REGISTRY
} from "@fuzzy-waddle/probable-waffle-campaign";
import { getPwActorDefinition } from "@fuzzy-waddle/probable-waffle-phaser/prefabs/definitions/actor-definitions";
import {
  CampaignAvailability,
  type CampaignChapterId,
  type CampaignMissionId,
  type CampaignProfileData,
  type CampaignProgressionModifier,
  ObjectNames
} from "@fuzzy-waddle/probable-waffle-protocol";
import type {
  LearnCampaignBestiaryEntry,
  LearnCampaignBonusEntry,
  LearnCampaignCodexSnapshot,
  LearnCampaignLoreEntry,
  LearnCampaignMissionChallengeItem,
  LearnCampaignMissionMasteryEntry,
  LearnCampaignRewardHistoryEntry
} from "../models/learn-models";
import { extractSpriteRef, formatMoveSpeedLabel } from "./learn-definition-formatters";
import type { LearnCampaignCodexServiceInterface } from "./learn-campaign-codex.service.interface";

interface AuthoredBestiarySpec {
  readonly id: string;
  readonly actorId: ObjectNames;
  readonly name: string;
  readonly kind: "monster" | "boss";
  readonly chapterId: CampaignChapterId;
  readonly missionIds: readonly CampaignMissionId[];
  readonly summary: string;
}

interface AuthoredLoreSpec {
  readonly id: string;
  readonly title: string;
  readonly chapterId: CampaignChapterId;
  readonly missionId: CampaignMissionId;
  readonly sourceKind: "mission" | "objective" | "cinematic" | "unlock";
  readonly sourceLabel: string;
  readonly requiredObjectiveId?: string;
  readonly requiredUnlockId?: string;
  readonly unlockHint: string;
  readonly body: string;
}

const AUTHORED_BESTIARY: readonly AuthoredBestiarySpec[] = [
  {
    id: "bestiary-cyclops",
    actorId: ObjectNames.Cyclops,
    name: "Riverland Cyclops",
    kind: "boss",
    chapterId: "two-homelands",
    missionIds: ["cyclops-and-sheep"],
    summary: "Towering one-eyed guardian blocking the river crossing. Vulnerable to clever lures and coordinated strikes."
  },
  {
    id: "bestiary-corpy",
    actorId: ObjectNames.Corpy,
    name: "Canyon Corpy",
    kind: "monster",
    chapterId: "two-homelands",
    missionIds: ["cyclops-and-sheep"],
    summary: "Territorial scavenger nesting along the river canyon ledges; raids stray livestock and scouts."
  },
  {
    id: "bestiary-wolf",
    actorId: ObjectNames.Wolf,
    name: "Wild Wolf",
    kind: "monster",
    chapterId: "two-homelands",
    missionIds: ["slingshooters-and-wolves"],
    summary: "Fast pack predator stalking the borderlands around Skaduwee hunting camps."
  },
  {
    id: "bestiary-snow-wendigo",
    actorId: ObjectNames.SnowWendigo,
    name: "Snow Wendigo",
    kind: "boss",
    chapterId: "two-homelands",
    missionIds: ["snow-wendigo-and-fire"],
    summary: "Frostbound apex beast drawn to dying campfires across the frozen mountain passes."
  },
  {
    id: "bestiary-sand-worm",
    actorId: ObjectNames.SandWorm,
    name: "Dune Sand Worm",
    kind: "boss",
    chapterId: "two-homelands",
    missionIds: ["sand-dunes-and-tivara-crystal"],
    summary: "Subterranean desert leviathan triggered by heavy marching vibrations across open dunes."
  },
  {
    id: "bestiary-stone-golem",
    actorId: ObjectNames.StoneGolem,
    name: "Ancient Stone Golem",
    kind: "monster",
    chapterId: "crystal-war",
    missionIds: ["joining-crystal"],
    summary: "Runic construct animated to defend crystal sanctums against intruders."
  },
  {
    id: "bestiary-skeleton-swordsman",
    actorId: ObjectNames.SkeletonSwordsman,
    name: "Risen Swordsman",
    kind: "monster",
    chapterId: "united-against-volcano",
    missionIds: ["cult-wars"],
    summary: "Undead vanguard raised by rival cult factions during the convergence."
  }
];

const AUTHORED_LORE: readonly AuthoredLoreSpec[] = [
  {
    id: "lore-ember-vision",
    title: "Echoes of the Ember Enclave",
    chapterId: "prologue",
    missionId: "dreams",
    sourceKind: "mission",
    sourceLabel: "Dreams",
    unlockHint: "Complete Dreams to unlock.",
    body: "Before the crystals fractured the frontier, Tivara and Skaduwee stood side by side beneath the Ember Enclave. The recurring dream reveals how old alliances shattered into suspicion."
  },
  {
    id: "lore-canyon-tablet",
    title: "Canyon Crossing Inscription",
    chapterId: "two-homelands",
    missionId: "cyclops-and-sheep",
    sourceKind: "objective",
    sourceLabel: "Cyclops & Sheep (Optional)",
    requiredObjectiveId: "optional-find-canyon-lore",
    unlockHint: "Discover the hidden canyon lore objective in Cyclops & Sheep.",
    body: "Carved into the river canyon wall by early Tivara shepherds, this tablet warns that the Cyclops only respects the scent of the valley's flocks—and remembers every trespasser."
  },
  {
    id: "lore-riverland-passage",
    title: "The Northern Frost Road",
    chapterId: "two-homelands",
    missionId: "cyclops-and-sheep",
    sourceKind: "unlock",
    sourceLabel: "Campaign Unlock",
    requiredUnlockId: "mission-snow-wendigo-and-fire",
    unlockHint: "Complete Cyclops & Sheep to unlock the northern pass.",
    body: "Beyond the river crossing lies the snowline where Skaduwee outriders keep beacon fires burning against the Wendigo packs."
  },
  {
    id: "lore-crystal-convergence",
    title: "The Twin Crystals",
    chapterId: "crystal-war",
    missionId: "joining-crystal",
    sourceKind: "mission",
    sourceLabel: "Joining Crystal",
    unlockHint: "Complete Joining Crystal (planned mission) to unlock.",
    body: "Ancient records speak of two resonant shards—solar Tivara amber and lunar Skaduwee frost—that amplify any faction capable of uniting them."
  }
];

/**
 * Derives Campaign Codex (bestiary, lore, tome/bonus history, and mission mastery) directly from
 * authored campaign registries, live actor definitions, and the player's campaign profile.
 */
@Injectable({ providedIn: "root" })
export class LearnCampaignCodexService implements LearnCampaignCodexServiceInterface {
  buildSnapshot(profileData: CampaignProfileData): LearnCampaignCodexSnapshot {
    const profile = profileData.profile;
    const completedSet = new Set<CampaignMissionId>([
      ...profileData.completedMissions.map((entry) => entry.missionId),
      ...(Object.keys(profile.missionMastery) as CampaignMissionId[])
    ]);
    const chapterTitles = new Map(AOTA_CAMPAIGN_CATALOG.chapters.map((chapter) => [chapter.id, chapter.title]));
    const missionMap = new Map(
      AOTA_CAMPAIGN_CATALOG.chapters.flatMap((chapter) => chapter.missions).map((mission) => [mission.id, mission])
    );

    const bestiary: LearnCampaignBestiaryEntry[] = AUTHORED_BESTIARY.map((spec) => {
      const missions = spec.missionIds.map((id) => missionMap.get(id)).filter((m): m is NonNullable<typeof m> => !!m);
      const isPlayable = missions.some((mission) => mission.availability === CampaignAvailability.Playable);
      const discovered = spec.missionIds.some((missionId) => completedSet.has(missionId));
      const definition = getPwActorDefinition(spec.actorId, null);
      const components = definition?.components;
      const firstMissionTitle = missions[0]?.title ?? spec.missionIds[0];
      return {
        id: spec.id,
        actorId: spec.actorId,
        name: spec.name,
        kind: spec.kind,
        chapterId: spec.chapterId,
        chapterTitle: chapterTitles.get(spec.chapterId) ?? spec.chapterId,
        missionIds: spec.missionIds,
        availability: isPlayable ? CampaignAvailability.Playable : CampaignAvailability.Planned,
        discovered,
        unlockHint: isPlayable
          ? `Complete ${firstMissionTitle} to record field notes.`
          : `Planned mission (${firstMissionTitle}).`,
        summary: spec.summary,
        sprite: extractSpriteRef(components?.info?.smallImage),
        maxHealth: components?.health?.maxHealth ?? null,
        maxArmour: components?.health?.maxArmour ?? null,
        moveSpeedLabel: formatMoveSpeedLabel(components?.translatable?.tileMoveDuration ?? null) ?? "—",
        primaryDamage: components?.attack?.attacks?.[0]?.damage ?? null
      };
    });

    const lore: LearnCampaignLoreEntry[] = AUTHORED_LORE.map((spec) => {
      const mission = missionMap.get(spec.missionId);
      const availability = mission?.availability ?? CampaignAvailability.Planned;
      const mastery = profile.missionMastery[spec.missionId];
      let discovered = false;
      if (spec.requiredObjectiveId) {
        discovered = Boolean(mastery?.completedObjectiveIds.includes(spec.requiredObjectiveId));
      } else if (spec.requiredUnlockId) {
        discovered = profile.progression.unlockIds.includes(spec.requiredUnlockId);
      } else {
        discovered = completedSet.has(spec.missionId);
      }
      return {
        id: spec.id,
        title: spec.title,
        chapterId: spec.chapterId,
        chapterTitle: chapterTitles.get(spec.chapterId) ?? spec.chapterId,
        sourceKind: spec.sourceKind,
        sourceLabel: spec.sourceLabel,
        availability,
        discovered,
        unlockHint: spec.unlockHint,
        body: spec.body
      };
    });

    const rewardSourceByUpgradeId = new Map<string, CampaignMissionId>();
    const rewardByClaimId = new Map<
      string,
      { readonly missionId: CampaignMissionId; readonly label: string; readonly kind: string }
    >();
    for (const mission of missionMap.values()) {
      const bundle = AOTA_CAMPAIGN_CONTENT_REGISTRY.getRewards(mission.id);
      for (const reward of bundle.rewards) {
        const claimKey = `${mission.id}:${reward.id}`;
        rewardByClaimId.set(claimKey, {
          missionId: mission.id,
          label: reward.id,
          kind: reward.kind
        });
        if (reward.kind === "stat-tome" && reward.upgradeId) {
          rewardSourceByUpgradeId.set(reward.upgradeId, mission.id);
        }
      }
    }

    const bonuses: LearnCampaignBonusEntry[] = AOTA_CAMPAIGN_PROGRESSION_REGISTRY.upgradeDefinitions().map((upgrade) => {
      const status = profile.progression.permanentUpgradeIds.includes(upgrade.id)
        ? "permanent"
        : profile.progression.purchasedUpgradeIds.includes(upgrade.id)
          ? "purchased"
          : profile.progression.discoveredUpgradeIds.includes(upgrade.id)
            ? "discovered"
            : "undiscovered";
      const sourceMissionId = rewardSourceByUpgradeId.get(upgrade.id) ?? null;
      return {
        id: upgrade.id,
        name: upgrade.title,
        scope: upgrade.scope.kind,
        status,
        modifiers: upgrade.modifiers.map(formatModifier),
        sourceMissionId,
        sourceMissionTitle: sourceMissionId ? (missionMap.get(sourceMissionId)?.title ?? sourceMissionId) : null
      };
    });

    const knownBonusIds = new Set(bonuses.map((entry) => entry.id));
    for (const upgradeId of [
      ...profile.progression.permanentUpgradeIds,
      ...profile.progression.purchasedUpgradeIds,
      ...profile.progression.discoveredUpgradeIds
    ]) {
      if (knownBonusIds.has(upgradeId)) continue;
      knownBonusIds.add(upgradeId);
      bonuses.push({
        id: upgradeId,
        name: upgradeId,
        scope: "global",
        status: profile.progression.permanentUpgradeIds.includes(upgradeId)
          ? "permanent"
          : profile.progression.purchasedUpgradeIds.includes(upgradeId)
            ? "purchased"
            : "discovered",
        modifiers: [],
        sourceMissionId: null,
        sourceMissionTitle: null
      });
    }

    const currencyNames = new Map(
      AOTA_CAMPAIGN_PROGRESSION_REGISTRY.currencyDefinitions().map((currency) => [currency.id, currency.title])
    );
    const walletBalances = Object.entries(profile.progression.wallet.balances).map(([currencyId, amount]) => ({
      currencyId,
      label: currencyNames.get(currencyId) ?? currencyId,
      amount
    }));

    const rewardHistory: LearnCampaignRewardHistoryEntry[] = profile.progression.rewardClaimIds.map((claimId) => {
      const matched = rewardByClaimId.get(claimId);
      const missionTitle = matched ? (missionMap.get(matched.missionId)?.title ?? matched.missionId) : "Campaign";
      return {
        claimId,
        missionId: matched?.missionId ?? null,
        missionTitle,
        rewardLabel: matched?.label ?? claimId,
        rewardKind: matched?.kind ?? "reward"
      };
    });

    const missionMastery: LearnCampaignMissionMasteryEntry[] = AOTA_CAMPAIGN_CATALOG.chapters.flatMap((chapter) =>
      chapter.missions.map((mission) => {
        const mastery = profile.missionMastery[mission.id];
        const content = AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission(mission.id);
        const dialogue = AOTA_CAMPAIGN_CONTENT_REGISTRY.getDialogue(mission.id);
        const textById = new Map<string, string>(dialogue.lines.map((line) => [line.textId, line.text]));
        const completedObjectives = new Set(mastery?.completedObjectiveIds ?? []);

        const challenges: LearnCampaignMissionChallengeItem[] = content.objectives
          .filter(
            (objective): objective is typeof objective & { kind: "secondary" | "optional" | "hidden" } =>
              objective.kind === "secondary" || objective.kind === "optional" || objective.kind === "hidden"
          )
          .map((objective) => ({
            id: objective.id,
            kind: objective.kind,
            title: textById.get(objective.titleTextId) ?? objective.id,
            completed: completedObjectives.has(objective.id)
          }));

        return {
          missionId: mission.id,
          order: mission.order,
          title: mission.title,
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          faction: mission.faction,
          availability: mission.availability,
          completed: completedSet.has(mission.id),
          firstCompletedAt: mastery?.firstCompletedAt ?? null,
          completionCount: mastery?.completionCount ?? 0,
          bestDifficulty: mastery?.bestDifficulty ?? null,
          bestDurationSeconds: mastery?.bestDurationSeconds ?? null,
          bestCasualties: mastery?.bestCasualties ?? null,
          challenges,
          completedChallengeCount: challenges.filter((item) => item.completed).length,
          totalChallengeCount: challenges.length
        };
      })
    );

    return {
      chapters: AOTA_CAMPAIGN_CATALOG.chapters.map((chapter) => ({ id: chapter.id, title: chapter.title })),
      bestiary,
      lore,
      walletBalances,
      bonuses,
      unlockIds: [...profile.progression.unlockIds],
      rewardHistory,
      missionMastery
    };
  }
}

function formatModifier(modifier: CampaignProgressionModifier): string {
  const statLabel = modifier.stat.replace(/-/g, " ");
  if (modifier.operation === "multiply") {
    const pct = Math.round((modifier.value - 1) * 100);
    return `${pct >= 0 ? "+" : ""}${pct}% ${statLabel}`;
  }
  return `${modifier.value >= 0 ? "+" : ""}${modifier.value} ${statLabel}`;
}
