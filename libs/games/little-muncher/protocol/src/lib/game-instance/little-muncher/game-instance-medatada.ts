import { GameInstanceMetadata, type GameInstanceMetadataData } from "@fuzzy-waddle/platform-game-sessions";

export interface LittleMuncherGameInstanceMetadataData extends GameInstanceMetadataData {
  name?: string;
}

export class LittleMuncherGameInstanceMetadata extends GameInstanceMetadata<LittleMuncherGameInstanceMetadataData> {}
