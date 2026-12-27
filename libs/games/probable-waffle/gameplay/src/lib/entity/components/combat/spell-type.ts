export enum SpellType {
  // Damage spells
  Snowstorm = "snowstorm", // AOE freeze + DoT
  Firestorm = "firestorm", // Persistent AOE burn zone
  SandWorm = "sandWorm", // Telegraphed ground-shake colossal sand worm eruption
  BansheeScream = "bansheeScream", // AOE stun
  BansheeTeleport = "BansheeTeleport", // Teleport
  MedusaGaze = "MedusaGaze", // AOE stun
  WendigoStomp = "WendigoStomp", // AOE stun
  WendigoBranches = "WendigoBranches", // AOE line of attack

  // Control spells
  FrostNova = "frostNova", // AOE slow (no stun)
  Surstromming = "surstromming", // AOE stun + poison damage + poison DoT

  // Healing spells
  HealingLight = "healingLight", // Single target instant heal
  HealingRain = "healingRain", // AOE heal over time zone

  // Summon spells
  HealingTotem = "healingTotem", // Spawns healing totem prefab
  FlySwarm = "flySwarm", // Spawns an attacking cloud of flies

  // Utility / transport abilities
  DigTunnel = "digTunnel" // TunnelingBadger digs a tunnel entrance at current tile and exit at target tile
}
