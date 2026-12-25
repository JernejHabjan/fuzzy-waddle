import {
  AOTA_CAMPAIGN_CONTENT_REGISTRY,
  ASHES_OF_THE_ANCIENTS_CAMPAIGN_ID,
  CampaignMissionRuntime,
  evaluateCinematicSkipConsensus,
  InMemoryCampaignCinematicSkipVotePort,
  LocalCampaignHostCoordinationPort,
  resolveCampaignParticipantLaunchSlots,
  serializeCampaignMissionRuntimeState
} from "@fuzzy-waddle/probable-waffle-campaign";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import { evaluateCampaignSaveEligibility } from "../data/campaign-save-eligibility";
import { SimulationPauseReason } from "../world/services/simulation-tick.service";

describe("Campaign co-op determinism, skip voting, and host save authority", () => {
  it("produces identical serialized runtime state across two peers for Cyclops & Sheep co-op", () => {
    const content = AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission("cyclops-and-sheep");
    const dialogue = AOTA_CAMPAIGN_CONTENT_REGISTRY.getDialogue("cyclops-and-sheep");
    const peerA = new CampaignMissionRuntime(ASHES_OF_THE_ANCIENTS_CAMPAIGN_ID, content, undefined, {
      difficulty: "normal",
      playerCount: 2,
      dialogue
    });
    const peerB = new CampaignMissionRuntime(ASHES_OF_THE_ANCIENTS_CAMPAIGN_ID, content, undefined, {
      difficulty: "normal",
      playerCount: 2,
      dialogue
    });

    peerA.start(0);
    peerB.start(0);

    for (let tick = 1; tick <= 10; tick += 1) {
      if (tick === 5) {
        peerA.enqueueEvent({ tick, kind: "dialogue.acknowledged", sourceId: "intro-wake", initiatorPlayerNumber: 1 });
        peerB.enqueueEvent({ tick, kind: "dialogue.acknowledged", sourceId: "intro-wake", initiatorPlayerNumber: 1 });
      }
      peerA.advanceTo(tick);
      peerB.advanceTo(tick);
      expect(serializeCampaignMissionRuntimeState(peerA.snapshot())).toBe(
        serializeCampaignMissionRuntimeState(peerB.snapshot())
      );
    }
  });

  it("requires consensus from all connected co-op players before accepting cinematic skip", () => {
    const port = new InMemoryCampaignCinematicSkipVotePort();
    const cinematicId = "intro-cinematic" as never;
    const connected = ["player-1", "player-3"];

    port.requestVote(cinematicId, "player-1", 1_000);
    expect(evaluateCinematicSkipConsensus(connected, port.snapshot()?.votes ?? [], 1_000, 2_000).status).toBe("pending");

    port.requestVote(cinematicId, "player-3", 2_500);
    expect(evaluateCinematicSkipConsensus(connected, port.snapshot()?.votes ?? [], 1_000, 2_500).status).toBe("accepted");

    port.restore(undefined);
    port.requestVote(cinematicId, "player-1", 1_000);
    expect(evaluateCinematicSkipConsensus(connected, port.snapshot()?.votes ?? [], 1_000, 12_000).status).toBe("expired");
  });

  it("restricts co-op campaign saving to the active host and transfers authority on host migration", () => {
    const base = {
      sceneActive: true,
      sessionState: GameSessionState.InProgress,
      runtime: undefined,
      pauseReasons: [] as SimulationPauseReason[],
      request: { kind: "manual" as const },
      isNetworkCoop: true
    };

    expect(evaluateCampaignSaveEligibility({ ...base, isHost: false }).eligible).toBe(false);
    expect(evaluateCampaignSaveEligibility({ ...base, isHost: true }).eligible).toBe(true);
    expect(
      evaluateCampaignSaveEligibility({ ...base, isHost: true, pauseReasons: [SimulationPauseReason.Reconnect] }).eligible
    ).toBe(false);

    const coordination = new LocalCampaignHostCoordinationPort();
    expect(coordination.hostPlayerNumber()).toBe(1);
    expect(coordination.authorizeSave({ requesterPlayerNumber: 1, kind: "manual", stable: false }).accepted).toBe(false);
    expect(coordination.authorizeSave({ requesterPlayerNumber: 1, kind: "manual", stable: true }).accepted).toBe(true);

    coordination.hostMigrated(3);
    expect(coordination.hostPlayerNumber()).toBe(3);
    expect(
      coordination.authorizeSave({ requesterPlayerNumber: 3, kind: "manual", stable: true }).coordinatingHostPlayerNumber
    ).toBe(3);
  });

  it("preserves solo player numbering while adding co-op ally slot for Cyclops & Sheep", () => {
    const content = AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission("cyclops-and-sheep");
    const soloSlots = resolveCampaignParticipantLaunchSlots(content.participants, {
      coop: content.coop,
      humanParticipantCount: 1
    });
    const coopSlots = resolveCampaignParticipantLaunchSlots(content.participants, {
      coop: content.coop,
      humanParticipantCount: 2
    });

    expect(soloSlots.map((slot) => [slot.participant.slotId, slot.playerNumber])).toEqual([
      ["tivara-player", 1],
      ["riverland-hostiles", 2]
    ]);
    expect(coopSlots.map((slot) => [slot.participant.slotId, slot.playerNumber])).toEqual([
      ["tivara-player", 1],
      ["riverland-hostiles", 2],
      ["tivara-ally", 3]
    ]);
  });
});
