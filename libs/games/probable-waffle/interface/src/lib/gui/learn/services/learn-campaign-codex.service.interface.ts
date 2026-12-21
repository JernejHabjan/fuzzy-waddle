import type { CampaignProfileData } from "@fuzzy-waddle/probable-waffle-protocol";
import type { LearnCampaignCodexSnapshot } from "../models/learn-models";

/**
 * Contract for deriving Campaign Codex & Mastery views in Learn from executable campaign
 * content registries, live actor definitions, and the player's {@link CampaignProfileData}.
 *
 * Planned (`skeleton`) campaign missions remain clearly labeled as planned and never fabricate
 * playable discovery or mastery state.
 */
export interface LearnCampaignCodexServiceInterface {
  buildSnapshot(profileData: CampaignProfileData): LearnCampaignCodexSnapshot;
}
