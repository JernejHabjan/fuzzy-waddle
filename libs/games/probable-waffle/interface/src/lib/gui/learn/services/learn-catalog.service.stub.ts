import { FactionType, ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import type { LearnCatalogSnapshot } from "../models/learn-models";
import type { LearnCatalogServiceInterface } from "./learn-catalog.service.interface";

const emptyCatalogSnapshot: LearnCatalogSnapshot = {
  factions: [
    {
      factionType: FactionType.Tivara,
      name: "Tivara",
      subtitle: "Desert Citadel",
      overview: "Test Tivara faction",
      playstyleHighlights: ["Durable frontline"],
      accentColor: "#f0c46b",
      mainBuildingId: ObjectNames.Sandhold,
      startingActorIds: [ObjectNames.Sandhold],
      workerId: ObjectNames.TivaraWorker,
      unitIds: [],
      buildingIds: [],
      buildingGroups: [],
      upgradeIds: [],
      spellIds: [],
      techTreeTiers: []
    }
  ],
  actorsById: {},
  upgradesById: {},
  spellsById: {},
  mechanics: []
};

export const learnCatalogServiceStub = {
  getCatalog: () => emptyCatalogSnapshot,
  getFaction: (factionType) => emptyCatalogSnapshot.factions.find((f) => f.factionType === factionType),
  getActor: (actorId) => emptyCatalogSnapshot.actorsById[actorId],
  getUpgrade: (upgradeId) => emptyCatalogSnapshot.upgradesById[upgradeId],
  getSpell: (spellId) => emptyCatalogSnapshot.spellsById[spellId],
  getMechanics: () => emptyCatalogSnapshot.mechanics
} satisfies LearnCatalogServiceInterface;
