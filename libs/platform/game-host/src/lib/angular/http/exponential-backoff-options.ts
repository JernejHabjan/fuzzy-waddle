/** Configuration contract for {@link ExponentialBackoff}. */
export interface ExponentialBackoffOptions {
  /** Initial delay in milliseconds applied after the first consecutive failure. Defaults to `5_000`. */
  readonly baseDelayMs?: number;
  /** Maximum capped delay in milliseconds across repeated failures. Defaults to `60_000`. */
  readonly maxDelayMs?: number;
  /** Growth factor applied per consecutive failure. Defaults to `2`. */
  readonly multiplier?: number;
  /** Clock source returning epoch milliseconds; override in tests for deterministic timing. */
  readonly now?: () => number;
}
