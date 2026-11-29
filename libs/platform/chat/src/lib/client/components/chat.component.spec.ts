import { provideZonelessChangeDetection } from "@angular/core";
import type { ChatMessage } from "../../chat";
import { ComponentFixture, TestBed } from "@angular/core/testing";

import { ChatComponent } from "./chat.component";
import { FormsModule } from "@angular/forms";
import { AvatarProviderService } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service";
import { avatarProviderServiceStub } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service.stub";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { ChatService } from "../data-access/chat.service";
import { Subject } from "rxjs";
import { provideRouter } from "@angular/router";

const chatServiceStub = {
  getMessages: () => Promise.resolve({ messages: [], total: 0, hasMore: false }),
  reportMessage: () => Promise.resolve()
};

describe("ChatComponent", () => {
  let component: ChatComponent;
  let fixture: ComponentFixture<ChatComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        {
          provide: AvatarProviderService,
          useValue: avatarProviderServiceStub
        },
        {
          provide: AuthService,
          useValue: authServiceStub
        },
        {
          provide: ChatService,
          useValue: chatServiceStub
        }
      ],
      imports: [ChatComponent, FormsModule]
    }).compileComponents();

    fixture = TestBed.createComponent(ChatComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput("messageListener", new Subject());
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("renders messages from a stream provided after initialization without another UI event", async () => {
    await fixture.whenStable();
    const messages = new Subject<ChatMessage>();
    fixture.componentRef.setInput("messageListener", messages);
    await fixture.whenStable();
    messages.next({ text: "First message", userId: "user", fullName: "Player", createdAt: new Date() });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("First message");
    messages.next({ text: "Second message", userId: "user", fullName: "Player", createdAt: new Date() });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("Second message");
  });
});
