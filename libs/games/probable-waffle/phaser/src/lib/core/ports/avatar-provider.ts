/** Narrow port for resolving deterministic player avatar data URIs inside Phaser scenes. */
export interface AvatarProviderPort {
  getAvatar(seed: string): string;
}
