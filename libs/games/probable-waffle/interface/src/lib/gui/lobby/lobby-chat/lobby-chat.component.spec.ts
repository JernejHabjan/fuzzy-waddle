import { TestBed } from "@angular/core/testing";
import { Component, input } from "@angular/core";
import { EMPTY } from "rxjs";
import { LobbyChatComponent } from "./lobby-chat.component";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { OptionsService } from "../../options/options.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { ChatComponent } from "@fuzzy-waddle/platform-chat/client/components/chat.component";
import { ChatService } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service";

@Component({ selector: "probable-waffle-lobby-chat", template: "" })
export class LobbyChatTestingComponent {}

@Component({ selector: "fuzzy-waddle-chat", template: "" })
class ConversationStub {
  readonly messageListener = input();
  readonly gameInstanceId = input();
  readonly profanityFilter = input();
}

describe("LobbyChatComponent", () => {
  it("defaults to Room and switches the visible tab to Global", async () => {
    const getMessageListener = jest.fn().mockResolvedValue(EMPTY);
    await TestBed.configureTestingModule({
      providers: [
        { provide: GameInstanceClientService, useValue: { currentGameInstanceId: "room-id" } },
        { provide: OptionsService, useValue: { gameSettings: { profanityFilter: false } } },
        { provide: AuthService, useValue: { userId: "viewer" } },
        { provide: ChatService, useValue: { getMessageListener } }
      ],
      imports: [LobbyChatComponent]
    })
      .overrideComponent(LobbyChatComponent, {
        remove: { imports: [ChatComponent] },
        add: { imports: [ConversationStub] }
      })
      .compileComponents();
    const fixture = TestBed.createComponent(LobbyChatComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const [room, global]: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll("button"));
    expect(room?.getAttribute("aria-pressed")).toBe("true");
    expect(getMessageListener).toHaveBeenCalledWith("room-id");
    global?.click();
    await fixture.whenStable();
    expect(global?.getAttribute("aria-pressed")).toBe("true");
  });
});
