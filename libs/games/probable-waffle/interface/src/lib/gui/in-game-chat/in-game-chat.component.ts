import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, type OnInit } from "@angular/core";
import { ChatComponent } from "@fuzzy-waddle/platform-chat/client/components/chat.component";
import { ChatService } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service";
import type { ChatMessage } from "@fuzzy-waddle/platform-chat";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import type { NgbModalRef } from "@ng-bootstrap/ng-bootstrap";
import type { Observable } from "rxjs";
import { GameInstanceClientService } from "../../communicators/game-instance-client.service";
import { OptionsService } from "../options/options.service";

@Component({
  selector: "probable-waffle-in-game-chat",
  imports: [ChatComponent],
  templateUrl: "./in-game-chat.component.html",
  styleUrl: "./in-game-chat.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class InGameChatComponent implements OnInit {
  private readonly game = inject(GameInstanceClientService);
  private readonly chat = inject(ChatService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly options = inject(OptionsService);
  protected readonly messages = signal<Observable<ChatMessage> | undefined>(undefined);
  protected get gameInstanceId() {
    return this.game.currentGameInstanceId;
  }
  fromGame = false;
  dialogRef?: NgbModalRef;

  async ngOnInit(): Promise<void> {
    if (!this.gameInstanceId) return;
    const listener = await this.chat.getMessageListener(this.gameInstanceId);
    if (!this.destroyRef.destroyed) this.messages.set(listener);
  }

  backToGame(): void {
    this.dialogRef?.close();
  }
}
