export interface IAvatarProviderService {
  getAvatar(seed: string): string;
  getBotAvatar(seed: string): string;
}
