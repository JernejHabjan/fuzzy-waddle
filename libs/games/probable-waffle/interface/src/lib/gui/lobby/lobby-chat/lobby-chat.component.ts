import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, type OnInit } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import type { ChatMessage } from "@fuzzy-waddle/platform-chat";
import { ChatComponent } from "@fuzzy-waddle/platform-chat/client/components/chat.component";
import { ChatService } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import type { Observable } from "rxjs";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { OptionsService } from "../../options/options.service";

@Component({
  selector: "probable-waffle-lobby-chat",
  imports: [ChatComponent],
  templateUrl: "./lobby-chat.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: "./lobby-chat.component.scss"
})
export class LobbyChatComponent implements OnInit {
  private readonly game = inject(GameInstanceClientService);
  private readonly chat = inject(ChatService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly options = inject(OptionsService);
  protected readonly active = signal<"room" | "global">("room");
  protected readonly room = signal<Observable<ChatMessage> | undefined>(undefined);
  protected readonly global = signal<Observable<ChatMessage> | undefined>(undefined);
  protected readonly unreadRoom = signal(0);
  protected readonly unreadGlobal = signal(0);
  protected get gameInstanceId() {
    return this.game.currentGameInstanceId;
  }

  async ngOnInit(): Promise<void> {
    if (!this.gameInstanceId) return;
    const [room, global] = await Promise.all([
      this.chat.getMessageListener(this.gameInstanceId),
      this.chat.getMessageListener()
    ]);
    if (this.destroyRef.destroyed) return;
    this.room.set(room);
    this.global.set(global);
    room?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((message) => {
      if (this.active() !== "room" && message.userId !== this.auth.userId) this.unreadRoom.update((count) => count + 1);
    });
    global?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((message) => {
      if (this.active() !== "global" && message.userId !== this.auth.userId)
        this.unreadGlobal.update((count) => count + 1);
    });
  }

  protected select(tab: "room" | "global"): void {
    this.active.set(tab);
    if (tab === "room") this.unreadRoom.set(0);
    else this.unreadGlobal.set(0);
  }
}
