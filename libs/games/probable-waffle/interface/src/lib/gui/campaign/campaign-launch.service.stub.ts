import type { CampaignDifficulty, CampaignMissionDefinition } from "@fuzzy-waddle/probable-waffle-protocol";
import { CampaignLaunchServiceInterface } from "./campaign-launch.service.interface";

export class CampaignLaunchServiceStub extends CampaignLaunchServiceInterface {
  startedMission?: CampaignMissionDefinition;
  hostedCoopMission?: CampaignMissionDefinition;
  override async startMission(mission: CampaignMissionDefinition, _difficulty?: CampaignDifficulty): Promise<void> {
    this.startedMission = mission;
  }
  override async hostCoopMission(mission: CampaignMissionDefinition, _difficulty?: CampaignDifficulty): Promise<void> {
    this.hostedCoopMission = mission;
  }
}
