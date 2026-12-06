import { provideZonelessChangeDetection } from "@angular/core";
import { Subject } from "rxjs";
import type { ChatMessage } from "@fuzzy-waddle/platform-chat";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ChatFloatComponent } from "./chat-float.component";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { ChatService } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service";
import { chatServiceStub } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service.stub";

describe("ChatFloatComponent", () => {
  let component: ChatFloatComponent;
  let fixture: ComponentFixture<ChatFloatComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChatFloatComponent, FontAwesomeTestingModule],
      providers: [provideZonelessChangeDetection(), { provide: ChatService, useValue: chatServiceStub }]
    }).compileComponents();

    fixture = TestBed.createComponent(ChatFloatComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("publishes a listener that resolves after initialization", async () => {
    const listener = new Subject<ChatMessage>();
    jest.spyOn(chatServiceStub, "getMessageListener").mockResolvedValueOnce(listener);
    await component.ngOnInit();
    expect(component["messageListener"]()).toBe(listener);
  });
});
