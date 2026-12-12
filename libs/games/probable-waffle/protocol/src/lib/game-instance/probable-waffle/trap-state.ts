/**
 * Lifecycle state of a constructed ground trap actor.
 * - `"armed"`: concealed from enemies and waiting for an enemy ground unit to step onto its tile.
 * - `"triggered"`: visibly extended after dealing damage and counting down until removal.
 * - `"expired"`: finished its extended window and awaiting silent cleanup.
 */
export type TrapState = "armed" | "triggered" | "expired";
