import { ChangeDetectionStrategy, Component, computed, input, output, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { type CampaignDifficulty } from "@fuzzy-waddle/probable-waffle-protocol";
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
type BonusScopeFilter = "all" | "global" | "hero" | "faction";
type MasteryDifficultyFilter = "all" | CampaignDifficulty;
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
 * Only renders unlocked/discovered bestiary entries, lore chronicles, discovered/earned bonuses,
 * and completed mission mastery records so locked or future campaign content is never spoiled.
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
  protected readonly chapterFilter = signal<string>("all");
  protected readonly bonusScopeFilter = signal<BonusScopeFilter>("all");
  protected readonly masteryDifficultyFilter = signal<MasteryDifficultyFilter>("all");
  protected readonly masterySort = signal<MasterySortKey>("campaign-order");

  protected readonly filteredBestiary = computed<readonly LearnCampaignBestiaryEntry[]>(() => {
    const kind = this.bestiaryKindFilter();
    const chapter = this.chapterFilter();
    const query = this.searchQuery().trim().toLowerCase();
    return this.snapshot().bestiary.filter((entry) => {
      if (!entry.discovered) return false;
      if (kind !== "all" && entry.kind !== kind) return false;
      if (chapter !== "all" && entry.chapterId !== chapter) return false;
      if (!query) return true;
      return (
        entry.name.toLowerCase().includes(query) ||
        entry.summary.toLowerCase().includes(query) ||
        entry.chapterTitle.toLowerCase().includes(query)
      );
    });
  });

  protected readonly selectedBestiaryEntry = computed<LearnCampaignBestiaryEntry | null>(() => {
    const id = this.selectedEntryId();
    const list = this.filteredBestiary();
    if (id) {
      const explicit = list.find((entry) => entry.id === id);
      if (explicit) return explicit;
    }
    return list[0] ?? null;
  });

  protected readonly filteredLore = computed<readonly LearnCampaignLoreEntry[]>(() => {
    const chapter = this.chapterFilter();
    const query = this.searchQuery().trim().toLowerCase();
    return this.snapshot().lore.filter((entry) => {
      if (!entry.discovered) return false;
      if (chapter !== "all" && entry.chapterId !== chapter) return false;
      if (!query) return true;
      return (
        entry.title.toLowerCase().includes(query) ||
        entry.sourceLabel.toLowerCase().includes(query) ||
        entry.body.toLowerCase().includes(query)
      );
    });
  });

  protected readonly filteredBonuses = computed<readonly LearnCampaignBonusEntry[]>(() => {
    const scope = this.bonusScopeFilter();
    const query = this.searchQuery().trim().toLowerCase();
    return this.snapshot().bonuses.filter((entry) => {
      if (entry.status === "undiscovered") return false;
      if (scope !== "all" && entry.scope !== scope) return false;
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
    const sortKey = this.masterySort();
    const query = this.searchQuery().trim().toLowerCase();

    const filtered = this.snapshot().missionMastery.filter((entry) => {
      if (!entry.completed) return false;
      if (chapter !== "all" && entry.chapterId !== chapter) return false;
      if (difficulty !== "all" && entry.bestDifficulty !== difficulty) return false;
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
    const completed = this.snapshot().missionMastery.filter((m) => m.completed);
    return {
      completedTotal: completed.length,
      hardClears: completed.filter((m) => m.bestDifficulty === "hard").length,
      challengesCompleted: completed.reduce((sum, m) => sum + m.completedChallengeCount, 0),
      challengesTotal: completed.reduce((sum, m) => sum + m.totalChallengeCount, 0)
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
