import { PartyClientService } from "../../../social/party-client.service";
import { partyClientServiceStub } from "../../../social/party-client.service.stub";
import { ComponentFixture, TestBed } from "@angular/core/testing";

import { MatchmakingComponent } from "./matchmaking.component";
import { FormsModule } from "@angular/forms";
import { Component, provideZonelessChangeDetection } from "@angular/core";
import { Subject } from "rxjs";
import { MatchmakingService } from "./matchmaking.service";
import type { ProbableWaffleGameFoundEvent } from "@fuzzy-waddle/probable-waffle-protocol";
import { RoomsService } from "../../../communicators/rooms/rooms.service";
import { roomsServiceStub } from "../../../communicators/rooms/rooms.service.stub";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { gameInstanceClientServiceStub } from "../../../communicators/game-instance-client.service.stub";

@Component({ selector: "probable-waffle-matchmaking", template: "", standalone: true, imports: [] })
export class MatchmakingTestingComponent {}

describe("MatchmakingComponent", () => {
  let component: MatchmakingComponent;
  let fixture: ComponentFixture<MatchmakingComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        { provide: PartyClientService, useValue: partyClientServiceStub },
        provideZonelessChangeDetection(),
        { provide: RoomsService, useValue: roomsServiceStub },
        { provide: GameInstanceClientService, useValue: gameInstanceClientServiceStub }
      ],
      imports: [MatchmakingComponent, FormsModule]
    }).compileComponents();

    fixture = TestBed.createComponent(MatchmakingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("renders a found match and countdown updates without another UI event", async () => {
    const found = new Subject<ProbableWaffleGameFoundEvent>();
    jest.spyOn(gameInstanceClientServiceStub, "getGameFoundListener").mockResolvedValueOnce(found);
    const service = TestBed.inject(MatchmakingService);
    await service.startSearching();
    found.next({ gameInstanceId: "match", userIds: [] });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("Joining game in 3 seconds");
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1000));
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("Joining game in 2 seconds");
  });
});
