export interface GameExitConfirmation {
  confirm(): Promise<boolean>;
}
