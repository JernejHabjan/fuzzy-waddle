/**
 * Door animation/passability state for a gate structure.
 */
export type GateState = "open" | "closing" | "closed" | "opening";

/**
 * Ownership mode deciding whether the gate responds automatically to nearby
 * enemies or remains locked open/closed by a manual player command.
 */
export type GateControlMode = "auto" | "manualOpen" | "manualClosed";

/**
 * Player-issued command action routed through CommandBusService for a gate.
 */
export type GateControlAction = "open" | "close" | "toggle" | "auto";

export const GATE_CONTROL_ACTIONS: readonly GateControlAction[] = ["open", "close", "toggle", "auto"];
