import { TestBed } from "@angular/core/testing";
import { Component, input } from "@angular/core";
import { EMPTY } from "rxjs";
import { ChatComponent } from "@fuzzy-waddle/platform-chat/client/components/chat.component";
import { ChatService } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service";
import { GameInstanceClientService } from "../../communicators/game-instance-client.service";
import { OptionsService } from "../options/options.service";
import { InGameChatComponent } from "./in-game-chat.component";

@Component({ selector: "fuzzy-waddle-chat", template: "" })
class ConversationStub {
  readonly messageListener = input();
  readonly gameInstanceId = input();
  readonly profanityFilter = input();
}

describe("InGameChatComponent", () => {
  it("subscribes to the same conversation as the lobby and offers no Global tab", async () => {
    const getMessageListener = jest.fn().mockResolvedValue(EMPTY);
    await TestBed.configureTestingModule({
      imports: [InGameChatComponent],
      providers: [
        { provide: GameInstanceClientService, useValue: { currentGameInstanceId: "room-id" } },
        { provide: OptionsService, useValue: { gameSettings: { profanityFilter: false } } },
        { provide: ChatService, useValue: { getMessageListener } }
      ]
    })
      .overrideComponent(InGameChatComponent, {
        remove: { imports: [ChatComponent] },
        add: { imports: [ConversationStub] }
      })
      .compileComponents();
    const fixture = TestBed.createComponent(InGameChatComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(getMessageListener).toHaveBeenCalledWith("room-id");
    expect(fixture.nativeElement.textContent).toContain("Match chat");
    expect(fixture.nativeElement.textContent).not.toContain("Global");
  });
});
