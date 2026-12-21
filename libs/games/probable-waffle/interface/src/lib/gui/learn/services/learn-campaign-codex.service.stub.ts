import type { CampaignProfileData } from "@fuzzy-waddle/probable-waffle-protocol";
import type { LearnCampaignCodexSnapshot } from "../models/learn-models";
import type { LearnCampaignCodexServiceInterface } from "./learn-campaign-codex.service.interface";

export const learnCampaignCodexServiceStub: LearnCampaignCodexServiceInterface = {
  buildSnapshot(_profileData: CampaignProfileData): LearnCampaignCodexSnapshot {
    return {
      chapters: [],
      bestiary: [],
      lore: [],
      walletBalances: [],
      bonuses: [],
      unlockIds: [],
      rewardHistory: [],
      missionMastery: []
    };
  }
};
