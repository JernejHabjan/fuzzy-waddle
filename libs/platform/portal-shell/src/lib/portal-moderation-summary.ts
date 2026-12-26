import { InjectionToken } from "@angular/core";

export interface PortalModerationSummaryProvider {
  getSummary(): Promise<{ pendingReportCount: number }>;
}

export const PORTAL_MODERATION_SUMMARY = new InjectionToken<PortalModerationSummaryProvider>(
  "PORTAL_MODERATION_SUMMARY"
);
