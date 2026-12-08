import type { ActorActionSetup } from "./actor-action-setup";

export interface PaginatedActorActionsResult {
  page: number;
  slots: Array<ActorActionSetup | undefined>;
}

/**
 * Creates a lightweight collector compatible with ActorActions' `actor_actions[index].setup(config)`
 * calls so non-delete actions can be gathered before paginating into the fixed HUD grid.
 */
export function createActionSetupCollector(
  collected: ActorActionSetup[],
  minimumCapacity: number
): Array<{ setup(config: ActorActionSetup): void }> {
  const capacity = Math.max(minimumCapacity, 24);
  return Array.from({ length: capacity }, () => ({
    setup(config: ActorActionSetup): void {
      collected.push(config);
    }
  }));
}

/**
 * Fits non-delete actions into the available HUD slots (typically 8 slots before Delete).
 * When all actions fit, returns them unchanged with zero extra navigation controls.
 * When actions overflow, reserves the final non-delete slot for page cycling so no action
 * is overwritten by the fixed Delete button.
 */
export function paginateActorActions(
  actions: readonly ActorActionSetup[],
  requestedPage: number,
  maxNonDeleteSlots: number,
  onSelectPage: (nextPage: number) => void
): PaginatedActorActionsResult {
  if (maxNonDeleteSlots <= 0) {
    return { page: 0, slots: [] };
  }

  if (actions.length <= maxNonDeleteSlots) {
    return {
      page: 0,
      slots: [...actions]
    };
  }

  if (maxNonDeleteSlots === 1) {
    return {
      page: 0,
      slots: [actions[0]]
    };
  }

  const pageSize = maxNonDeleteSlots - 1;
  const pageCount = Math.ceil(actions.length / pageSize);
  const page = Math.max(0, Math.min(requestedPage, pageCount - 1));
  const start = page * pageSize;
  const pageItems = actions.slice(start, start + pageSize);
  const isLastPage = page === pageCount - 1;
  const nextPage = isLastPage ? 0 : page + 1;

  const slots: Array<ActorActionSetup | undefined> = Array.from({ length: maxNonDeleteSlots });
  pageItems.forEach((item, index) => {
    slots[index] = item;
  });

  slots[maxNonDeleteSlots - 1] = isLastPage
    ? {
        icon: {
          key: "gui",
          frame: "action_icons/back.png",
          origin: { x: 0.5, y: 0.5 }
        },
        visible: true,
        action: () => onSelectPage(nextPage),
        tooltipInfo: {
          title: "Back",
          description: "Return to previous actions",
          iconKey: "gui",
          iconFrame: "action_icons/back.png",
          iconOrigin: { x: 0.5, y: 0.5 }
        }
      }
    : {
        icon: {
          key: "gui",
          frame: "action_icons/arrow.png",
          origin: { x: 0.5, y: 0.5 }
        },
        visible: true,
        action: () => onSelectPage(nextPage),
        tooltipInfo: {
          title: "More Actions",
          description: `View additional actions (${page + 1}/${pageCount})`,
          iconKey: "gui",
          iconFrame: "action_icons/arrow.png",
          iconOrigin: { x: 0.5, y: 0.5 }
        }
      };

  return { page, slots };
}
