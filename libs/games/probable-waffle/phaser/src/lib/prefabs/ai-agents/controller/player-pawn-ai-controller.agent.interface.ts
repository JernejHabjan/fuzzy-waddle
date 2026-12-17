import { State } from "mistreevous";

import type { PlayerPawnRangeType } from "./player-pawn-range-type";
import type { PlayerPawnCooldownType } from "./player-pawn-cooldown-type";
export type { PlayerPawnRangeType } from "./player-pawn-range-type";
export type { PlayerPawnCooldownType } from "./player-pawn-cooldown-type";

export interface IPlayerPawnControllerAgent {
  // Player Orders and Status
  OrderExistsInQueue(): boolean;
  HasCurrentOrder(): boolean;
  AssignNextOrderFromQueue(): State;
  PlayerOrderIs(orderType: string): boolean;

  // Assign orders
  AssignDropOffResourcesOrder(): Promise<State>;
  AssignGatherResourcesOrder(): Promise<State>;
  AssignEnemy(source: string): State;
  AssignEnemyInRange(source: string): State;
  AssignMoveRandomlyInRange(range: number): Promise<State>;

  // Status Effects
  IsStunned(): boolean;
  IsSlowed(): boolean;

  // Combat-related Actions
  HasAttackComponent(): boolean;
  TargetIsAlive(): boolean;
  /* InRange is not condition but promisey action until this is addressed - https://github.com/nikkorn/mistreevous/issues/95 */
  InRange(type: PlayerPawnRangeType): State | Promise<State>;
  Attack(): State;
  HoldPosition(): State;
  Patrol(): State;
  NoEnemiesVisible(): boolean;
  AnyEnemyVisible(): boolean;
  AnyAttackableEnemyVisible(): boolean;
  AssignAttackableEnemyToCurrentOrder(): State;
  AssignInRangeEnemyToCurrentOrder(): State;
  CanAttackCurrentTarget(): boolean;
  CooldownReady(type: PlayerPawnCooldownType): boolean;
  Attacked(): boolean;

  // Healing
  Heal(): State;
  CanHeal(): boolean;
  HasHealerComponent(): boolean;

  // Spell Casting
  HasSpellComponent(): boolean;
  HasAutocastSpellReady(): boolean;
  CastAutocastSpell(): State;

  // Farm tending
  TargetHasTendableComponent(): boolean;
  GrowthReady(): boolean;
  GrowthPercentBelow(threshold: number): boolean;
  AssignSelfAsTender(): State;
  UnassignSelfAsTender(): State;
  MoveToRandomSpotOnTarget(): Promise<State>;
  PlaySeedingAnimation(): State;
  PlayTendingAnimation(): State;

  // Resource Gathering
  AcquireNewResourceSource(): Promise<State>;
  AcquireNewResourceDrain(): Promise<State>;
  GatherResource(): Promise<State>;
  DropOffResources(): Promise<State>;
  ContinueGathering(): State;
  TargetHasResources(): boolean;
  AnyHighValueResourceVisible(): boolean;
  GatherHighValueResource(): State;
  HasHarvestComponent(): boolean;
  NeedsGatherDropOff(): boolean;
  /** Cargo presence is independent of current pack capacity, particularly after restore or balance changes. */
  HasCarriedResources(): boolean;

  // Construction and Building
  ConstructBuilding(): State;
  CanAssignBuilder(): boolean;
  HasBuilderComponent(): boolean;
  LeaveConstructionSiteOrCurrentContainer(): State;
  AssignNextBuildOrder(): Promise<State>;
  RecoverNextBuildOrder(): Promise<State>;

  // Repair
  ConstructionSiteFinished(): boolean;
  TargetHealthFull(): boolean;
  RepairBuilding(): State;
  CanAssignRepairer(): boolean;

  // Moat Refilling
  TargetIsDugMoat(): boolean;
  RefillMoatTile(): State;

  // Movement
  CanBoardContainerNow(): boolean;
  MoveToTarget(type: PlayerPawnRangeType): Promise<State>;
  MoveToTargetOrLocation(type: PlayerPawnRangeType): Promise<State>;
  MoveToLocation(): Promise<State>;
  Stop(fromNode: string): State;
  TargetExists(): boolean;
  TargetOrLocationExists(): boolean;

  // Utility
  Succeed(): State;
  Fail(): State;
  Log(message: string): State;
}
