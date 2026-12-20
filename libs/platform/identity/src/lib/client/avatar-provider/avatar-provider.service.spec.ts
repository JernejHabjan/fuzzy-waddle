import { TestBed } from "@angular/core/testing";
import { createAvatar } from "@dicebear/core";
import * as bottts from "@dicebear/bottts";
import * as pixelArt from "@dicebear/pixel-art";
import { AvatarProviderService } from "./avatar-provider.service";

jest.mock("@dicebear/core", () => ({
  createAvatar: jest.fn(() => ({ toDataUri: () => "data:image/svg+xml;utf8,avatar" }))
}));

describe("AvatarProviderService", () => {
  let service: AvatarProviderService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AvatarProviderService);
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("uses the robot and pixel-art styles with the supplied seeds", () => {
    expect(service.getBotAvatar("bot-1")).toBe("data:image/svg+xml;utf8,avatar");
    expect(createAvatar).toHaveBeenCalledWith(bottts, { seed: "bot-1" });
    expect(service.getAvatar("human-1")).toBe("data:image/svg+xml;utf8,avatar");
    expect(createAvatar).toHaveBeenCalledWith(pixelArt, { seed: "human-1" });
  });
});
