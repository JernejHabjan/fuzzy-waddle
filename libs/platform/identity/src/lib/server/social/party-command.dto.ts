import { IsIn, IsInt, IsOptional, IsUUID, Min } from "class-validator";
import { PartyAction, type PartyCommand } from "../../social/party";
import type { SocialUserId } from "../../social/social-identifiers";

export class PartyCommandDto implements PartyCommand {
  @IsIn(Object.values(PartyAction))
  readonly action!: PartyAction;

  @IsOptional()
  @IsUUID()
  readonly targetUserId?: SocialUserId;

  @IsOptional()
  @IsUUID()
  readonly invitationId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  readonly revision?: number;
}
