import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import {
  AOTA_CAMPAIGN_PROGRESSION_REGISTRY,
  createInitialCampaignProfile
} from "@fuzzy-waddle/probable-waffle-campaign";
import { LearnCampaignCodexService } from "../../services/learn-campaign-codex.service";
import { LearnCampaignCodexComponent } from "./learn-campaign-codex.component";

describe("LearnCampaignCodexComponent", () => {
  const codexService = new LearnCampaignCodexService();

  function createFixture(tab: "bestiary" | "lore" | "progression" | "mastery") {
    const profile = createInitialCampaignProfile(AOTA_CAMPAIGN_PROGRESSION_REGISTRY);
    const snapshot = codexService.buildSnapshot({
      completedMissions: [{ missionId: "cyclops-and-sheep", completedAt: "2026-01-02T00:00:00.000Z" }],
      profile: {
        ...profile,
        missionMastery: {
          "cyclops-and-sheep": {
            firstCompletedAt: "2026-01-02T00:00:00.000Z",
            completionCount: 1,
            bestDifficulty: "normal",
            bestDurationSeconds: 300,
            bestCasualties: 2,
            completedObjectiveIds: ["optional-find-canyon-lore"]
          }
        }
      }
    });

    TestBed.configureTestingModule({
      imports: [LearnCampaignCodexComponent],
      providers: [provideRouter([])]
    });
    const fixture = TestBed.createComponent(LearnCampaignCodexComponent);
    fixture.componentRef.setInput("snapshot", snapshot);
    fixture.componentRef.setInput("activeTab", tab);
    fixture.detectChanges();
    return fixture;
  }

  it("renders only discovered bestiary entries and hides locked monsters", () => {
    const fixture = createFixture("bestiary");
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain("Riverland Cyclops");
    expect(text).not.toContain("Dune Sand Worm");
  });

  it("renders only unlocked lore entries and hides locked lore", () => {
    const fixture = createFixture("lore");
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain("Canyon Crossing Inscription");
    expect(text).not.toContain("The Twin Crystals");
  });

  it("renders only completed mission mastery metrics and hides locked missions", () => {
    const fixture = createFixture("mastery");
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain("Cyclops & Sheep");
    expect(text).toContain("5:00");
    expect(text).toContain("2");
    expect(text).not.toContain("Joining Crystal");
  });
});
