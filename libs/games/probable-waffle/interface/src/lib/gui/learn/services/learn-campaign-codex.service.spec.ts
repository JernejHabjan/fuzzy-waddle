import {
  AOTA_CAMPAIGN_PROGRESSION_REGISTRY,
  createInitialCampaignProfile
} from "@fuzzy-waddle/probable-waffle-campaign";
import { CampaignAvailability, type CampaignProfileData } from "@fuzzy-waddle/probable-waffle-protocol";
import { LearnCampaignCodexService } from "./learn-campaign-codex.service";

describe("LearnCampaignCodexService", () => {
  const service = new LearnCampaignCodexService();

  function createProfileData(): CampaignProfileData {
    return {
      profile: createInitialCampaignProfile(AOTA_CAMPAIGN_PROGRESSION_REGISTRY),
      completedMissions: []
    };
  }

  it("derives bestiary, lore, and mastery with locked defaults for a fresh profile", () => {
    const snapshot = service.buildSnapshot(createProfileData());

    expect(snapshot.chapters.length).toBeGreaterThan(0);
    expect(snapshot.bestiary.length).toBeGreaterThan(0);
    expect(snapshot.bestiary.every((entry) => !entry.discovered)).toBe(true);
    expect(snapshot.lore.every((entry) => !entry.discovered)).toBe(true);

    const cyclops = snapshot.bestiary.find((entry) => entry.id === "bestiary-cyclops");
    expect(cyclops?.availability).toBe(CampaignAvailability.Playable);
    expect(cyclops?.maxHealth).toBeGreaterThan(0);

    const sandWorm = snapshot.bestiary.find((entry) => entry.id === "bestiary-sand-worm");
    expect(sandWorm?.availability).toBe(CampaignAvailability.Planned);
  });

  it("marks discovered monsters, lore objectives, bonuses, and mission mastery from profile data", () => {
    const base = createProfileData();
    const snapshot = service.buildSnapshot({
      completedMissions: [
        { missionId: "dreams", completedAt: "2026-01-01T00:00:00.000Z" },
        { missionId: "cyclops-and-sheep", completedAt: "2026-01-02T00:00:00.000Z" }
      ],
      profile: {
        ...base.profile,
        progression: {
          ...base.profile.progression,
          permanentUpgradeIds: ["tome-solar-might"],
          unlockIds: ["mission-snow-wendigo-and-fire"],
          rewardClaimIds: ["cyclops-and-sheep:riverland-crystal"]
        },
        missionMastery: {
          "cyclops-and-sheep": {
            firstCompletedAt: "2026-01-02T00:00:00.000Z",
            completionCount: 2,
            bestDifficulty: "hard",
            bestDurationSeconds: 410,
            bestCasualties: 1,
            completedObjectiveIds: ["optional-find-canyon-lore"]
          }
        }
      }
    });

    expect(snapshot.bestiary.find((e) => e.id === "bestiary-cyclops")?.discovered).toBe(true);
    expect(snapshot.lore.find((e) => e.id === "lore-canyon-tablet")?.discovered).toBe(true);
    expect(snapshot.lore.find((e) => e.id === "lore-riverland-passage")?.discovered).toBe(true);
    expect(snapshot.bonuses.find((b) => b.id === "tome-solar-might")?.status).toBe("permanent");
    expect(snapshot.rewardHistory).toHaveLength(1);

    const cyclopsMastery = snapshot.missionMastery.find((entry) => entry.missionId === "cyclops-and-sheep");
    expect(cyclopsMastery?.bestDifficulty).toBe("hard");
    expect(cyclopsMastery?.bestDurationSeconds).toBe(410);
    expect(cyclopsMastery?.bestCasualties).toBe(1);
    expect(cyclopsMastery?.completedChallengeCount).toBe(1);
    expect(cyclopsMastery?.totalChallengeCount).toBeGreaterThanOrEqual(1);
  });
});
