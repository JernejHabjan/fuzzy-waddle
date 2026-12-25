import Phaser from "phaser";
import {
  GameSaveKind,
  GameSaveScope,
  ObjectNames,
  ProbableWaffleGameCommandTypes,
  ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameMode,
  ProbableWaffleMapEnum,
  skirmishReplayCompatibilityError,
  type AllScenesEventData,
  type GameCommand,
  type ReplayViewerSettings,
  type ProbableWaffleGameInstanceData
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSavePort } from "@fuzzy-waddle/probable-waffle-gameplay";
import { Subject } from "rxjs";
import { GameOptionsService } from "../../../core/game-options.service";
import { CommandBusService } from "../multiplayer/command-bus.service";
import { commandBusTestScene } from "../multiplayer/tests/command-bus-test-scene";
import { SimulationTickService } from "../simulation-tick.service";
import { SceneActorCreator } from "../scene-actor-creator";
import { ReplayRecorderService } from "./replay-recorder.service";
import { ReplayPlaybackService } from "./replay-playback.service";
import { SkirmishReplayPlayback } from "./skirmish-replay-playback";
import { getSceneService } from "../scene-component-helpers";

function createScene(
  options: {
    data?: ProbableWaffleGameInstanceData;
    autoSave?: boolean;
    viewer?: ReplayViewerSettings;
    asyncApplication?: boolean;
  } = {}
) {
  const scene = commandBusTestScene();
  const gameInstance = options.data ? new ProbableWaffleGameInstance(options.data) : scene.baseGameData.gameInstance;
  if (!options.data) {
    Object.assign(gameInstance.gameInstanceMetadata.data, {
      type: ProbableWaffleGameInstanceType.Skirmish,
      name: "Replay test",
      rndSeed: 17
    });
    gameInstance.gameMode = new ProbableWaffleGameMode();
    gameInstance.gameMode.data.map = ProbableWaffleMapEnum.RiverCrossing;
  }

  const settings = new GameOptionsService();
  settings.gameSettings.automaticallySaveReplays = options.autoSave ?? true;
  const save = jest.fn().mockResolvedValue(undefined);
  const allScenes = new Subject<AllScenesEventData>();
  const onShutdown = new Subject<void>();
  Object.assign(scene.baseGameData, {
    gameInstance,
    replayViewer: options.viewer,
    components: [settings, Object.assign(Object.create(GameSavePort.prototype), { save })]
  });
  Object.defineProperties(scene, {
    onShutdown: { value: onShutdown },
    communicator: {
      value: { allScenes: Object.assign(allScenes, { emit: (event: AllScenesEventData) => allScenes.next(event) }) }
    },
    time: { value: {} },
    tweens: { value: {} }
  });

  const bus = new CommandBusService(scene);
  const clock = new SimulationTickService(scene, gameInstance.gameState?.data.simulationTick, true);
  scene.getSceneGameData().services.push(bus, clock);
  bus.initSkirmish(clock);
  const observed: Array<{ tick: number; player: number; charge: number }> = [];
  let charge = 0;
  clock.tick$.subscribe(() => {
    charge *= 2;
  });
  bus.command$.subscribe(async (command) => {
    if (options.asyncApplication) await Promise.resolve();
    charge = charge * 3 + command.playerNumber;
    observed.push({ tick: clock.currentTick, player: command.playerNumber, charge });
    bus.reportOutcome(command, "applied", "applied");
  });
  return {
    scene,
    gameInstance,
    bus,
    clock,
    observed,
    save,
    allScenes,
    frame: (delta = 50, settle = true) => {
      scene.events.emit(Phaser.Scenes.Events.UPDATE, 0, delta);
      if (settle) jest.runAllTimers();
    },
    close: () => {
      onShutdown.next();
      scene.events.emit(Phaser.Scenes.Events.SHUTDOWN);
    }
  };
}

const input = (playerNumber: number) => ({
  type: ProbableWaffleGameCommandTypes.Concede as const,
  playerNumber,
  actorIds: [],
  reason: "test"
});

function issue(bus: CommandBusService, playerNumber: number): GameCommand {
  const receipt = bus.dispatchAi(input(playerNumber), {
    intentId: `test-intent:${playerNumber}`,
    effectId: `test-effect:${playerNumber}`,
    commitmentKey: `test:${playerNumber}`
  });
  if (receipt.status !== "dispatched") throw new Error("Command admission failed");
  return receipt.command;
}

describe("Skirmish replay round trip", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  it("persists applied commands in input order and plays through the recorded terminal tick at a different speed", () => {
    const live = createScene();
    const recorder = new ReplayRecorderService();
    recorder.init(live.scene, structuredClone(live.gameInstance.data));
    issue(live.bus, 3);
    issue(live.bus, 2);
    issue(live.bus, 3);
    expect(live.observed).toEqual([]);
    live.frame();
    live.frame();
    issue(live.bus, 2);
    live.frame(150);
    live.close();

    expect(live.save).toHaveBeenCalledTimes(1);
    const archive = live.save.mock.calls[0][0];
    expect(archive).toMatchObject({ scope: GameSaveScope.Skirmish, kind: GameSaveKind.Archive });
    const data: ProbableWaffleGameInstanceData = JSON.parse(JSON.stringify(archive.gameInstanceData));
    expect(skirmishReplayCompatibilityError(data)).toBeUndefined();
    const playback = createScene({ data });
    const statuses: AllScenesEventData[] = [];
    playback.allScenes.subscribe((event) => {
      if (event.name === "replay.finished") statuses.push(event);
    });
    new ReplayPlaybackService().init(playback.scene);
    expect(playback.scene.isSpectator).toBe(true);
    expect(playback.bus.dispatch(input(2)).status).toBe("rejected");
    expect(playback.bus.dispatchDeterministic(input(2)).status).toBe("rejected");

    playback.allScenes.next({ name: "replay.pause", data: { paused: true } });
    playback.frame(100);
    expect(playback.clock.currentTick).toBe(0);
    playback.allScenes.next({ name: "replay.speed", data: { speed: 2 } });
    playback.allScenes.next({ name: "replay.pause", data: { paused: false } });
    playback.frame(100);
    playback.frame(100);
    expect(playback.observed).toEqual(live.observed);
    expect(playback.clock.currentTick).toBe(5);
    jest.runAllTimers();
    expect(statuses).toEqual([{ name: "replay.finished", data: {} }]);
    playback.allScenes.next({ name: "replay.pause", data: { paused: false } });
    playback.frame();
    expect(playback.clock.currentTick).toBe(5);
    playback.close();
    expect(playback.save).not.toHaveBeenCalled();

    const interrupted = createScene({ data: structuredClone(data) });
    const staleFinished = jest.fn();
    interrupted.allScenes.subscribe((event) => {
      if (event.name === "replay.finished") staleFinished();
    });
    new ReplayPlaybackService().init(interrupted.scene);
    interrupted.frame(200);
    interrupted.frame(50, false);
    interrupted.scene.events.emit(Phaser.Scenes.Events.DESTROY);
    jest.runAllTimers();
    expect(staleFinished).not.toHaveBeenCalled();

    const damaged = structuredClone(data);
    const replay = damaged.gameInstanceMetadataData?.startOptions.replayData;
    if (!replay?.debugData) throw new Error("Missing replay integrity data");
    Reflect.set(replay.debugData.tickDigests, 0, null);
    expect(skirmishReplayCompatibilityError(damaged)).toContain("invalid command integrity data");
  });

  it("seeks across every tick, stops on target, and rebuilds backwards from the same archive", () => {
    const live = createScene();
    const recorder = new ReplayRecorderService();
    recorder.init(live.scene, structuredClone(live.gameInstance.data));
    live.frame(400);
    live.frame(100);
    issue(live.bus, 2);
    live.frame(400);
    live.frame(100);
    const archive = recorder.captureArchive();
    if (!archive) throw new Error("Missing replay archive");
    const data = archive.gameInstanceData;

    const first = createScene({ data: structuredClone(data) });
    new ReplayPlaybackService().init(first.scene);
    first.allScenes.next({ name: "replay.pause", data: { paused: true } });
    first.allScenes.next({ name: "replay.vision", data: { playerNumber: 3 } });
    first.allScenes.next({ name: "replay.speed", data: { speed: 2 } });
    first.allScenes.next({ name: "replay.seek", data: { tick: 17 } });
    first.frame(50, false);
    // Command-free ticks 1..10 advance synchronously; command tick 11 yields for settlement.
    expect(first.clock.currentTick).toBe(11);
    jest.runAllTimers();
    expect(first.clock.currentTick).toBe(17);
    expect(first.clock.isPaused).toBe(true);
    expect(first.observed).toEqual(live.observed);

    let rewind: ReplayViewerSettings | undefined;
    first.allScenes.subscribe((event) => {
      if (event.name === "replay.rewind") rewind = event.data;
    });
    first.allScenes.next({ name: "replay.seek", data: { tick: 5 } });
    expect(rewind).toEqual({ paused: true, speed: 2, playerNumber: 3, targetTick: 5, archiveStartTick: 0 });
    first.close();

    const rebuilt = createScene({ data: structuredClone(data), viewer: rewind });
    new ReplayPlaybackService().init(rebuilt.scene);
    rebuilt.frame();
    jest.runAllTimers();
    expect(rebuilt.clock.currentTick).toBe(5);
    expect(rebuilt.clock.isPaused).toBe(true);
    expect(rebuilt.observed).toEqual([]);
    rebuilt.allScenes.next({ name: "replay.seek", data: { tick: 999 } });
    rebuilt.frame();
    jest.runAllTimers();
    rebuilt.frame();
    jest.runAllTimers();
    expect(rebuilt.clock.currentTick).toBe(20);
    expect(rebuilt.observed).toEqual(live.observed);
    expect(rebuilt.clock.isPaused).toBe(true);
    let resumeFromEnd: ReplayViewerSettings | undefined;
    rebuilt.allScenes.subscribe((event) => {
      if (event.name === "replay.rewind") resumeFromEnd = event.data;
    });
    rebuilt.allScenes.next({ name: "replay.seek", data: { tick: 20 } });
    expect(resumeFromEnd).toBeUndefined();
    rebuilt.allScenes.next({ name: "replay.seek", data: { tick: 12 } });
    expect(resumeFromEnd).toEqual({
      paused: false,
      speed: 2,
      playerNumber: 3,
      targetTick: 12,
      archiveStartTick: 0
    });
    const resumed = createScene({ data: structuredClone(data), viewer: resumeFromEnd });
    new ReplayPlaybackService().init(resumed.scene);
    resumed.frame();
    expect(resumed.clock.currentTick).toBe(12);
    expect(resumed.clock.isPaused).toBe(false);
    resumed.frame();
    expect(resumed.clock.currentTick).toBeGreaterThan(12);
    resumed.close();
    rebuilt.close();
    live.close();
    expect(archive.replayArchiveSaveId).toEqual(expect.any(String));
    expect(live.save).toHaveBeenCalledTimes(1);
    expect(live.save).toHaveBeenCalledWith(
      expect.objectContaining({ replayArchiveSaveId: archive.replayArchiveSaveId })
    );
    expect(first.save).not.toHaveBeenCalled();
    expect(rebuilt.save).not.toHaveBeenCalled();
  });

  it("settles asynchronous command outcomes at the same tick during playback and seeks", async () => {
    const live = createScene({ asyncApplication: true });
    const recorder = new ReplayRecorderService();
    recorder.init(live.scene, structuredClone(live.gameInstance.data));
    issue(live.bus, 2);
    live.frame(150, false);
    await jest.runAllTimersAsync();
    const archive = recorder.captureArchive();
    if (!archive) throw new Error("Missing replay archive");

    for (const seek of [false, true]) {
      const fixture = createScene({ data: structuredClone(archive.gameInstanceData), asyncApplication: true });
      const statuses: AllScenesEventData[] = [];
      fixture.allScenes.subscribe((event) => {
        if (event.name === "replay.finished") statuses.push(event);
      });
      new ReplayPlaybackService().init(fixture.scene);
      if (seek) fixture.allScenes.next({ name: "replay.seek", data: { tick: 3 } });
      fixture.frame(150, false);
      await jest.runAllTimersAsync();
      expect(fixture.observed).toEqual(live.observed);
      expect(statuses).toEqual([{ name: "replay.finished", data: {} }]);
      fixture.close();
    }

    live.close();
  });

  it("checks movement settlement identity across frames and reports divergence without interrupting playback", () => {
    const live = createScene();
    const recorder = new ReplayRecorderService();
    recorder.init(live.scene, structuredClone(live.gameInstance.data));
    const command = issue(live.bus, 2);
    live.frame(150);
    live.bus.reportOutcome(command, "completed", "applied");
    live.frame();
    const archive = recorder.captureArchive();
    if (!archive) throw new Error("Missing replay archive");

    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    for (const kind of ["completed", "failed"] as const) {
      const fixture = createScene({ data: structuredClone(archive.gameInstanceData) });
      const statuses: AllScenesEventData[] = [];
      fixture.allScenes.subscribe((event) => {
        if (event.name === "replay.finished" || event.name === "replay.diverged") statuses.push(event);
      });
      new ReplayPlaybackService().init(fixture.scene);
      fixture.frame(100);
      fixture.bus.reportOutcome(command, kind, kind === "completed" ? "applied" : "application_failed");
      fixture.frame(100);
      expect(statuses).toEqual(
        kind === "completed"
          ? [{ name: "replay.finished", data: {} }]
          : [{ name: "replay.diverged" }, { name: "replay.finished", data: {} }]
      );
      expect(fixture.clock.currentTick).toBe(4);
      fixture.close();
    }
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
    live.close();
  });

  it("uses the recorded production output id so later commands can address the spawned unit", () => {
    const live = createScene();
    const recorder = new ReplayRecorderService();
    recorder.init(live.scene, structuredClone(live.gameInstance.data));
    const execution = {
      schemaVersion: 1,
      source: "ai",
      commandId: "2:0:0:authority-test",
      commitmentKey: "test-production",
      authorityEpoch: 0,
      sequence: 0
    } as const;
    const command = {
      type: ProbableWaffleGameCommandTypes.Production,
      actorName: ObjectNames.SkaduweeWorker,
      playerNumber: 2,
      actorIds: ["producer"],
      tick: 1,
      execution
    } satisfies GameCommand;
    const context = { execution, playerNumber: 2, actorIds: command.actorIds };
    const batch = { tick: 1, playerNumber: 2, commands: [command] };
    live.bus.emitRecordedBatch(batch);
    live.frame();
    live.bus.playReplayBatch(batch);
    live.bus.reportOutcome(command, "completed", "applied", command.actorIds, ["sim-a933b128"]);
    live.frame();
    const archive = recorder.captureArchive();
    if (!archive) throw new Error("Missing replay archive");

    const fixture = createScene({ data: archive.gameInstanceData });
    new ReplayPlaybackService().init(fixture.scene);
    const playback = getSceneService(fixture.scene, SkirmishReplayPlayback);
    fixture.frame();
    expect(playback?.getProductionActorId({ ...context, actorIds: ["different-producer"] })).toBeUndefined();
    expect(playback?.getProductionActorId(context)).toBe("sim-a933b128");
    fixture.bus.reportOutcome(command, "completed", "applied", command.actorIds, ["sim-a933b128"]);
    expect(playback?.getProductionActorId(context)).toBeUndefined();
    fixture.close();
    live.close();
  });

  it("captures a saved segment at its detached frontier even when automatic archives are disabled", () => {
    const initial = createScene();
    const data = initial.gameInstance.data;
    Object.assign(data.gameInstanceMetadataData!.startOptions, { loadFromSave: true });
    Object.assign(data.gameStateData!, { simulationTick: 30 });
    const live = createScene({ data, autoSave: false });
    const recorder = new ReplayRecorderService();
    recorder.init(live.scene, structuredClone(live.gameInstance.data));
    const input = issue(live.bus, 2);
    expect(live.bus.getPendingCommandBatches()).toEqual([{ tick: 31, playerNumber: 2, commands: [input] }]);
    live.frame();
    const archive = recorder.captureArchive();
    issue(live.bus, 3);
    live.frame();
    live.close();

    expect(live.save).not.toHaveBeenCalled();
    const replay = archive?.gameInstanceData.gameInstanceMetadataData?.startOptions.replayData;
    expect(archive?.gameInstanceData.gameStateData?.simulationTick).toBe(30);
    expect(replay?.endTick).toBe(31);
    expect(replay?.commands).toEqual([{ tick: 31, playerNumber: 2, commands: [input] }]);
    initial.close();
  });

  it.each([ProbableWaffleGameInstanceType.Campaign, ProbableWaffleGameInstanceType.Replay])(
    "excludes session type %s from recording",
    (type) => {
      const fixture = createScene();
      const data = fixture.gameInstance.data;
      data.gameInstanceMetadataData!.type = type;
      const recorder = new ReplayRecorderService();
      recorder.init(fixture.scene, data);
      fixture.frame();
      expect(recorder.captureArchive()).toBeUndefined();
      fixture.close();
      expect(fixture.save).not.toHaveBeenCalled();
    }
  );

  it("records multiplayer matches with multiple human players, but skips spectators and reconnect gaps", () => {
    const mp = createScene();
    const mpData = mp.gameInstance.data;
    mpData.gameInstanceMetadataData!.type = ProbableWaffleGameInstanceType.Matchmaking;
    for (const player of mpData.players ?? []) {
      if (player.playerControllerData?.playerDefinition) {
        player.playerControllerData.playerDefinition.playerType = 0; // Human
      }
    }
    const recorder = new ReplayRecorderService();
    recorder.init(mp.scene, structuredClone(mpData));
    mp.frame();
    const archive = recorder.captureArchive();
    expect(archive).toBeDefined();
    expect(skirmishReplayCompatibilityError(archive!.gameInstanceData)).toBeUndefined();

    // A mid-match reconnect snapshot fast-forward invalidates the local archive rather than saving a gapped stream.
    mp.clock.fastForwardTo(50);
    mp.frame();
    expect(recorder.captureArchive()).toBeUndefined();
    mp.close();

    // Spectators do not record local archives.
    const spectator = createScene();
    Object.defineProperty(spectator.scene, "isSpectator", { value: true });
    const spectatorRecorder = new ReplayRecorderService();
    spectatorRecorder.init(spectator.scene, structuredClone(spectator.gameInstance.data));
    spectator.frame();
    expect(spectatorRecorder.captureArchive()).toBeUndefined();
    spectator.close();
  });

  it("captures periodic keyframes with adaptive thinning and uses them for forward and backward jumps", () => {
    const live = createScene();
    const saveAllKnownActorsToGameState = jest.fn();
    live.scene.getSceneGameData().services.push(
      Object.assign(Object.create(SceneActorCreator.prototype), { saveAllKnownActorsToGameState })
    );
    const recorder = new ReplayRecorderService(100, 4);
    recorder.init(live.scene, structuredClone(live.gameInstance.data));
    for (let index = 0; index < 450; index++) {
      live.frame();
    }
    const archive = recorder.captureArchive();
    live.close();
    if (!archive) throw new Error("Missing replay archive");

    // Captures at 100, 200, 300, 400 triggered thinning at maxKeyframes=4 -> keeps [200, 400] and doubles interval to 200.
    const replay = archive.gameInstanceData.gameInstanceMetadataData?.startOptions.replayData;
    expect(replay?.keyframes?.map((kf) => kf.tick)).toEqual([200, 400]);

    const sound = { mute: false };
    const viewer = createScene({ data: archive.gameInstanceData });
    Object.assign(viewer.scene, { sound });
    const rewinds: Array<{ targetTick?: number; keyframeTick?: number; archiveStartTick?: number }> = [];
    viewer.allScenes.subscribe((event) => {
      if (event.name === "replay.rewind") rewinds.push(event.data);
    });
    new ReplayPlaybackService().init(viewer.scene);

    // Short forward seek (<200 ticks) steps in-place and mutes audio until target is reached.
    viewer.allScenes.emit({ name: "replay.seek", data: { tick: 10 } });
    expect(rewinds).toHaveLength(0);
    expect(sound.mute).toBe(true);
    viewer.frame();
    expect(viewer.clock.currentTick).toBe(10);
    expect(sound.mute).toBe(false);

    // Large forward jump past keyframe 400 emits a keyframe jump instead of stepping 390+ ticks.
    viewer.allScenes.emit({ name: "replay.seek", data: { tick: 430 } });
    expect(rewinds).toEqual([{ paused: false, speed: 1, targetTick: 430, keyframeTick: 400, archiveStartTick: 0 }]);
    viewer.close();

    // Booting directly from keyframe 400 advances cleanly to 430 and rewinds to 210 via keyframe 200.
    const keyframe400 = replay!.keyframes!.find((kf) => kf.tick === 400)!;
    const bootedData = structuredClone(archive.gameInstanceData);
    bootedData.gameStateData = structuredClone(keyframe400.gameStateData);
    bootedData.players = structuredClone(keyframe400.players);
    bootedData.gameInstanceMetadataData!.startOptions.loadFromSave = true;
    const booted = createScene({
      data: bootedData,
      viewer: { paused: false, speed: 1, targetTick: 430, keyframeTick: 400, archiveStartTick: 0 }
    });
    const bootedRewinds: Array<{ targetTick?: number; keyframeTick?: number; archiveStartTick?: number }> = [];
    booted.allScenes.subscribe((event) => {
      if (event.name === "replay.rewind") bootedRewinds.push(event.data);
    });
    new ReplayPlaybackService().init(booted.scene);
    expect(booted.clock.currentTick).toBe(400);
    booted.frame();
    expect(booted.clock.currentTick).toBe(430);

    booted.allScenes.emit({ name: "replay.seek", data: { tick: 210 } });
    expect(bootedRewinds).toEqual([
      { paused: false, speed: 1, targetTick: 210, keyframeTick: 200, archiveStartTick: 0 }
    ]);
    booted.close();

    // Rewinding from keyframe 400 to before the first keyframe (tick 50) must clear keyframeTick rather than inherit 400.
    const rewindBeforeFirst = createScene({
      data: bootedData,
      viewer: { paused: false, speed: 1, targetTick: 400, keyframeTick: 400, archiveStartTick: 0 }
    });
    const earlyRewinds: Array<{ targetTick?: number; keyframeTick?: number; archiveStartTick?: number }> = [];
    rewindBeforeFirst.allScenes.subscribe((event) => {
      if (event.name === "replay.rewind") earlyRewinds.push(event.data);
    });
    new ReplayPlaybackService().init(rewindBeforeFirst.scene);
    rewindBeforeFirst.allScenes.emit({ name: "replay.seek", data: { tick: 50 } });
    expect(earlyRewinds).toEqual([{ paused: false, speed: 1, targetTick: 50, archiveStartTick: 0 }]);
    rewindBeforeFirst.close();
  });
});
