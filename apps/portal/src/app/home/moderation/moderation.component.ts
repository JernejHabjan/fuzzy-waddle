import { ChangeDetectorRef, Component, inject, type OnInit, ChangeDetectionStrategy } from "@angular/core";
import { DatePipe } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ChatReportStatus, UserAccountStatus } from "@fuzzy-waddle/platform-database-schema";
import {
  type ModerationQueueDto,
  type ModerationReportDto,
  type ModerationReportGroupDto
} from "@fuzzy-waddle/platform-chat";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { ModerationService } from "../../data-access/moderation/moderation.service";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { getRoleIcon, getRoleLabel } from "@fuzzy-waddle/platform-identity/client/utils/app-role-presentation";

@Component({
  selector: "fuzzy-waddle-moderation",
  templateUrl: "./moderation.component.html",
  styleUrls: ["./moderation.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [HomeNavComponent, DatePipe, FormsModule, FaIconComponent]
})
export class ModerationComponent implements OnInit {
  protected queue: ModerationQueueDto = { groups: [], bannedUsers: [], pendingReportCount: 0 };
  protected isLoading = false;
  protected errorMessage = "";
  protected banUntilByUserId: Record<string, string> = {};
  protected banNoteByUserId: Record<string, string> = {};
  protected readonly ChatReportStatus = ChatReportStatus;
  protected readonly UserAccountStatus = UserAccountStatus;
  protected readonly getRoleIcon = getRoleIcon;
  protected readonly getRoleLabel = getRoleLabel;
  private readonly moderationService = inject(ModerationService);
  private readonly cdr = inject(ChangeDetectorRef);

  async ngOnInit(): Promise<void> {
    await this.loadReports();
  }

  protected async loadReports(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = "";
    this.cdr.markForCheck();
    try {
      this.queue = await this.moderationService.getReports();
    } catch (error) {
      console.error("Failed to load moderation reports:", error);
      this.errorMessage = "Could not load moderation reports.";
    } finally {
      this.isLoading = false;
      this.cdr.markForCheck();
    }
  }

  protected async updateReport(report: ModerationReportDto, status: ChatReportStatus): Promise<void> {
    await this.moderationService.updateReportStatus(report.id, {
      status: status as typeof ChatReportStatus.Reviewed | typeof ChatReportStatus.Actioned
    });
    await this.loadReports();
  }

  protected async banUser(group: ModerationReportGroupDto): Promise<void> {
    if (!group.reportedUserId) {
      return;
    }

    await this.moderationService.banUser(group.reportedUserId, {
      bannedUntil: this.banUntilByUserId[group.reportedUserId] || null,
      moderationNote: this.banNoteByUserId[group.reportedUserId] || "Banned from chat moderation queue"
    });
    this.banUntilByUserId[group.reportedUserId] = "";
    this.banNoteByUserId[group.reportedUserId] = "";
    await this.loadReports();
  }

  protected async unbanUser(userId: string): Promise<void> {
    await this.moderationService.unbanUser(userId);
    await this.loadReports();
  }

  protected isUserBanned(group: ModerationReportGroupDto): boolean {
    return group.reportedUserAccountStatus === UserAccountStatus.Disabled || group.reportedUserBannedUntil != null;
  }
}
