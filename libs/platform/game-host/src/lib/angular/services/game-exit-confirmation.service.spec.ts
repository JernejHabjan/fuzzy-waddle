import { TestBed } from "@angular/core/testing";
import { NgbModal } from "@ng-bootstrap/ng-bootstrap";
import { GameExitConfirmationService } from "./game-exit-confirmation.service";

describe("GameExitConfirmationService", () => {
  const modal = { open: jest.fn() };
  let service: GameExitConfirmationService;

  beforeEach(() => {
    modal.open.mockReset();
    TestBed.configureTestingModule({ providers: [{ provide: NgbModal, useValue: modal }] });
    service = TestBed.inject(GameExitConfirmationService);
  });

  it("uses one prompt for repeated requests, and honors the player's decision", async () => {
    const result = Promise.withResolvers<boolean>();
    modal.open.mockReturnValueOnce({ result: result.promise });
    const first = service.confirm();
    const second = service.confirm();
    expect(second).toBe(first);
    expect(modal.open).toHaveBeenCalledTimes(1);

    result.reject("dismissed");
    await expect(first).resolves.toBe(false);
    modal.open.mockReturnValueOnce({ result: Promise.resolve(true) });
    await expect(service.confirm()).resolves.toBe(true);
    expect(modal.open).toHaveBeenCalledTimes(2);
  });
});
