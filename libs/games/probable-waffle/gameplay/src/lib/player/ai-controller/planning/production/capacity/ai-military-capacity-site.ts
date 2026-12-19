import type { TerritoryPlacementRule } from "../../../../../entity/components/construction/territory-placement-rule";
import type { AiObservation, AiObservedActor } from "../../../contracts/observation/ai-observation";
import type { AiFortificationState } from "../../../contracts/state/ai-fortification-state";
import {
  aiFortificationGateClearanceFilter,
  aiTerritoryPlacementFilter,
  selectConstructionPosition
} from "../../construction/ai-construction-site-selector";
import { isAiProducerPositionExposed, reachableAiConstructionTiles } from "../../construction/ai-producer-safety";

/** Builder preference never vetoes all capacity: try the next available worker when the first has no known legal route/site. */
export function selectAiMilitaryCapacitySite(args: {
  readonly observation: AiObservation;
  readonly builders: readonly AiObservedActor[];
  readonly decisionSequence: number;
  readonly ordinal: number;
  readonly selectedTileKeys: Set<string>;
  readonly footprintRadiusTiles: number;
  readonly safePolicy: boolean;
  readonly threats: readonly AiObservedActor[];
  readonly fortifications: readonly AiFortificationState[];
  readonly territoryPlacement?: TerritoryPlacementRule;
}) {
  for (const builder of args.builders) {
    const reachable = args.safePolicy ? reachableAiConstructionTiles(args.observation, builder) : null;
    const position = selectConstructionPosition(
      args.observation,
      builder,
      args.decisionSequence,
      args.ordinal,
      args.selectedTileKeys,
      args.footprintRadiusTiles,
      aiTerritoryPlacementFilter(
        args.territoryPlacement,
        aiFortificationGateClearanceFilter(
          args.fortifications,
          args.safePolicy
            ? (cell) =>
                reachable?.has(cell.tileKey) === true &&
                !isAiProducerPositionExposed({ ...cell.position, z: cell.elevation }, args.threats)
            : undefined
        )
      )
    );
    if (position) return { builder, position };
  }
  return null;
}
