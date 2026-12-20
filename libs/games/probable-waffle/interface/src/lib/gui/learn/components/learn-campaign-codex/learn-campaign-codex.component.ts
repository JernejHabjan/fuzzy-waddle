import { ChangeDetectionStrategy, Component, computed, input, output, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { CampaignAvailability, type CampaignDifficulty } from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasSpriteComponent } from "../../../../components/atlas-sprite/atlas-sprite.component";
import type {
  LearnCampaignBestiaryEntry,
  LearnCampaignBonusEntry,
  LearnCampaignCodexSnapshot,
  LearnCampaignLoreEntry,
  LearnCampaignMissionMasteryEntry,
  LearnCampaignTabId
} from "../../models/learn-models";

type BestiaryKindFilter = "all" | "monster" | "boss";
type DiscoveryFilter = "all" | "discovered" | "undiscovered";
type BonusScopeFilter = "all" | "global" | "hero" | "faction";
type BonusStatusFilter = "all" | "earned" | "unowned";
type MasteryDifficultyFilter = "all" | CampaignDifficulty | "uncompleted";
type MasteryAvailabilityFilter = "all" | "playable" | "planned";
type MasterySortKey =
  | "campaign-order"
  | "fastest-time"
  | "fewest-casualties"
  | "highest-difficulty"
  | "challenge-completion";

const CAMPAIGN_TABS: readonly { readonly id: LearnCampaignTabId; readonly label: string }[] = [
  { id: "bestiary", label: "Bestiary" },
  { id: "lore", label: "Lore & Chronicle" },
  { id: "progression", label: "Tomes & Bonuses" },
  { id: "mastery", label: "Mission Mastery" }
];

const DIFFICULTY_RANK: Record<CampaignDifficulty, number> = { story: 1, normal: 2, hard: 3 };

/**
 * Campaign Codex & Mastery view inside the Learn encyclopedia.
 * Renders campaign bestiary (monsters/bosses), lore discovery, tome/permanent bonus history,
 * and mission mastery comparison filters derived from executable campaign content and profile state.
 */
@Component({
  selector: "probable-waffle-learn-campaign-codex",
  imports: [RouterLink, AtlasSpriteComponent],
  templateUrl: "./learn-campaign-codex.component.html",
  styleUrl: "./learn-campaign-codex.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LearnCampaignCodexComponent {
  readonly snapshot = input.required<LearnCampaignCodexSnapshot>();
  readonly activeTab = input.required<LearnCampaignTabId>();
  readonly searchQuery = input<string>("");
  readonly selectedEntryId = input<string | null>(null);

  readonly selectTab = output<LearnCampaignTabId>();
  readonly selectEntry = output<string | null>();

  protected readonly tabs = CAMPAIGN_TABS;
  protected readonly bestiaryKindFilter = signal<BestiaryKindFilter>("all");
  protected readonly discoveryFilter = signal<DiscoveryFilter>("all");
  protected readonly chapterFilter = signal<string>("all");
  protected readonly bonusScopeFilter = signal<BonusScopeFilter>("all");
  protected readonly bonusStatusFilter = signal<BonusStatusFilter>("all");
  protected readonly masteryDifficultyFilter = signal<MasteryDifficultyFilter>("all");
  protected readonly masteryAvailabilityFilter = signal<MasteryAvailabilityFilter>("all");
  protected readonly masterySort = signal<MasterySortKey>("campaign-order");

  protected readonly filteredBestiary = computed<readonly LearnCampaignBestiaryEntry[]>(() => {
    const kind = this.bestiaryKindFilter();
    const discovery = this.discoveryFilter();
    const chapter = this.chapterFilter();
    const query = this.searchQuery().trim().toLowerCase();
    return this.snapshot().bestiary.filter((entry) => {
      if (kind !== "all" && entry.kind !== kind) return false;
      if (discovery === "discovered" && !entry.discovered) return false;
      if (discovery === "undiscovered" && entry.discovered) return false;
      if (chapter !== "all" && entry.chapterId !== chapter) return false;
      if (!query) return true;
      return (
        entry.name.toLowerCase().includes(query) ||
        (entry.discovered && entry.summary.toLowerCase().includes(query)) ||
        entry.chapterTitle.toLowerCase().includes(query)
      );
    });
  });

  protected readonly selectedBestiaryEntry = computed<LearnCampaignBestiaryEntry | null>(() => {
    const id = this.selectedEntryId();
    const list = this.filteredBestiary();
    if (id) {
      const explicit = this.snapshot().bestiary.find((entry) => entry.id === id);
      if (explicit) return explicit;
    }
    return list[0] ?? null;
  });

  protected readonly filteredLore = computed<readonly LearnCampaignLoreEntry[]>(() => {
    const discovery = this.discoveryFilter();
    const chapter = this.chapterFilter();
    const query = this.searchQuery().trim().toLowerCase();
    return this.snapshot().lore.filter((entry) => {
      if (discovery === "discovered" && !entry.discovered) return false;
      if (discovery === "undiscovered" && entry.discovered) return false;
      if (chapter !== "all" && entry.chapterId !== chapter) return false;
      if (!query) return true;
      return (
        entry.title.toLowerCase().includes(query) ||
        entry.sourceLabel.toLowerCase().includes(query) ||
        (entry.discovered && entry.body.toLowerCase().includes(query))
      );
    });
  });

  protected readonly filteredBonuses = computed<readonly LearnCampaignBonusEntry[]>(() => {
    const scope = this.bonusScopeFilter();
    const status = this.bonusStatusFilter();
    const query = this.searchQuery().trim().toLowerCase();
    return this.snapshot().bonuses.filter((entry) => {
      if (scope !== "all" && entry.scope !== scope) return false;
      const earned = entry.status === "permanent" || entry.status === "purchased";
      if (status === "earned" && !earned) return false;
      if (status === "unowned" && earned) return false;
      if (!query) return true;
      return (
        entry.name.toLowerCase().includes(query) ||
        entry.modifiers.some((mod) => mod.toLowerCase().includes(query))
      );
    });
  });

  protected readonly filteredMastery = computed<readonly LearnCampaignMissionMasteryEntry[]>(() => {
    const chapter = this.chapterFilter();
    const difficulty = this.masteryDifficultyFilter();
    const availability = this.masteryAvailabilityFilter();
    const sortKey = this.masterySort();
    const query = this.searchQuery().trim().toLowerCase();

    const filtered = this.snapshot().missionMastery.filter((entry) => {
      if (chapter !== "all" && entry.chapterId !== chapter) return false;
      if (availability === "playable" && entry.availability !== CampaignAvailability.Playable) return false;
      if (availability === "planned" && entry.availability !== CampaignAvailability.Planned) return false;
      if (difficulty === "uncompleted" && entry.completed) return false;
      if (difficulty !== "all" && difficulty !== "uncompleted" && entry.bestDifficulty !== difficulty) return false;
      if (!query) return true;
      return (
        entry.title.toLowerCase().includes(query) ||
        entry.chapterTitle.toLowerCase().includes(query) ||
        entry.faction.toLowerCase().includes(query)
      );
    });

    return [...filtered].sort((left, right) => {
      switch (sortKey) {
        case "fastest-time":
          return (left.bestDurationSeconds ?? Number.MAX_SAFE_INTEGER) -
            (right.bestDurationSeconds ?? Number.MAX_SAFE_INTEGER) || left.order - right.order;
        case "fewest-casualties":
          return (left.bestCasualties ?? Number.MAX_SAFE_INTEGER) -
            (right.bestCasualties ?? Number.MAX_SAFE_INTEGER) || left.order - right.order;
        case "highest-difficulty":
          return (
            (right.bestDifficulty ? DIFFICULTY_RANK[right.bestDifficulty] : 0) -
              (left.bestDifficulty ? DIFFICULTY_RANK[left.bestDifficulty] : 0) || left.order - right.order
          );
        case "challenge-completion":
          return right.completedChallengeCount - left.completedChallengeCount || left.order - right.order;
        default:
          return left.order - right.order;
      }
    });
  });

  protected readonly masterySummary = computed(() => {
    const missions = this.snapshot().missionMastery;
    const playable = missions.filter((m) => m.availability === CampaignAvailability.Playable);
    return {
      completedTotal: missions.filter((m) => m.completed).length,
      missionTotal: missions.length,
      completedPlayable: playable.filter((m) => m.completed).length,
      playableTotal: playable.length,
      hardClears: missions.filter((m) => m.bestDifficulty === "hard").length,
      challengesCompleted: missions.reduce((sum, m) => sum + m.completedChallengeCount, 0),
      challengesTotal: missions.reduce((sum, m) => sum + m.totalChallengeCount, 0)
    };
  });

  protected onTabClick(tabId: LearnCampaignTabId): void {
    this.selectTab.emit(tabId);
  }

  protected onSelectEntry(entryId: string): void {
    this.selectEntry.emit(entryId);
  }

  protected onChapterChange(event: Event): void {
    this.chapterFilter.set((event.target as HTMLSelectElement).value);
  }

  protected onMasteryDifficultyChange(event: Event): void {
    this.masteryDifficultyFilter.set((event.target as HTMLSelectElement).value as MasteryDifficultyFilter);
  }

  protected onMasteryAvailabilityChange(event: Event): void {
    this.masteryAvailabilityFilter.set((event.target as HTMLSelectElement).value as MasteryAvailabilityFilter);
  }

  protected onMasterySortChange(event: Event): void {
    this.masterySort.set((event.target as HTMLSelectElement).value as MasterySortKey);
  }

  protected formatDuration(seconds: number | null): string {
    if (seconds === null || seconds < 0) return "—";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }
}
