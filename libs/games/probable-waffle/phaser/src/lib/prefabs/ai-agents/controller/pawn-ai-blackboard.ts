import Phaser from "phaser";
import { Blackboard } from "../../../ai/blackboard";
import { OrderData } from "../../../ai/OrderData";
import { OrderType } from "../../../ai/order-type";
import { Subject } from "rxjs";
import { PawnOrderObservation } from "../orders/pawn-order-observation";

export const RELEASED_PURSUIT_TARGET_MEMORY_KEY = "releasedPursuitTargetActorId";

export class PawnAiBlackboard extends Blackboard {
  private orderQueue: OrderData[] = [];
  private currentOrder?: OrderData;
  /** Runtime-only cancellation generation; pending lookups cannot enqueue across replacement or restore. */
  private revision = 0;
  private standingRevision = 0;

  get orderRevision(): number {
    return this.revision;
  }

  /** Records standing-order replacements even if the new order has already ended when a Move lookup resolves. */
  get standingOrderRevision(): number {
    return this.standingRevision;
  }
  private memory: Map<string, any> = new Map();
  private status: "idle" | "executing" | "paused" = "idle";
  private failedOrders: OrderData[] = [];
  cancellationHandler?: () => void;
  queuedOrderCancellationHandler?: (orders: readonly OrderData[]) => void;
  currentOrderChanged = new Subject<OrderData | undefined>();

  getStatus(): string {
    return this.status;
  }

  setStatus(newStatus: "idle" | "executing" | "paused"): void {
    this.status = newStatus;
  }

  addOrder(order: OrderData): void {
    this.revision += 1;
    this.orderQueue.push(order);
    PawnOrderObservation.enqueued(this, order);
  }

  /** Standing orders occupy the queue head until an explicit player order replaces them. */
  getStandingOrder(): OrderData | undefined {
    const head = this.peekNextPlayerOrder() ?? this.currentOrder;
    if (head?.orderType === OrderType.Patrol || head?.orderType === OrderType.HoldPosition) return head;
    return undefined;
  }

  /** A queued input replaces a standing order because that order has no natural end. */
  applyPlayerOrder(order: OrderData, queue: boolean): void {
    if (queue && !this.getStandingOrder()) this.addOrder(order);
    else this.overrideOrderQueueAndActiveOrder(order);
  }

  anyOrderInQueue(): boolean {
    return !!this.orderQueue.length;
  }

  pullNextPlayerOrder(): OrderData | undefined {
    return this.orderQueue.shift();
  }

  peekNextPlayerOrder(): OrderData | undefined {
    if (this.orderQueue.length) {
      return this.orderQueue[0];
    }
    return undefined;
  }

  /** Returns a read-only snapshot used to settle command effects on actor teardown. */
  getQueuedOrders(): readonly OrderData[] {
    return [...this.orderQueue];
  }

  getCurrentOrder(): OrderData | undefined {
    return this.currentOrder;
  }

  setCurrentOrder(order?: OrderData): void {
    const previous = this.currentOrder;
    this.currentOrder = order;
    if (previous !== order) {
      this.revision += 1;
      this.currentOrderChanged.next(order);
    }
  }

  resetAll(): void {
    this.orderQueue = [];
    this.resetCurrentOrder();
    this.memory.clear();
    this.failedOrders = [];
    this.status = "idle";
  }

  overrideOrderQueueAndActiveOrder(orderData: OrderData): void {
    if (orderData.orderType === OrderType.Patrol || orderData.orderType === OrderType.HoldPosition) {
      this.standingRevision += 1;
    }
    const queuedOrders = this.orderQueue.filter((order) => order !== this.currentOrder);
    this.resetCurrentOrder();
    if (queuedOrders.length > 0) this.queuedOrderCancellationHandler?.(queuedOrders);
    this.orderQueue = [orderData];
    this.revision += 1;
    PawnOrderObservation.enqueued(this, orderData);
  }

  resetCurrentOrder(callCancellationHandler: boolean = true): void {
    this.revision += 1;
    if (callCancellationHandler) {
      this.cancellationHandler?.();
    }
    const previous = this.currentOrder;
    this.currentOrder = undefined;
    if (previous !== undefined) {
      this.currentOrderChanged.next(undefined);
    }
  }

  remember<T>(key: string, value: T): void {
    this.memory.set(key, value);
  }

  recall<T>(key: string): T | undefined {
    return this.memory.get(key);
  }

  forget(key: string): void {
    this.memory.delete(key);
  }

  addFailedOrder(order: OrderData): void {
    this.failedOrders.push(order);
  }

  getFailedOrders(): OrderData[] {
    return [...this.failedOrders];
  }

  popCurrentOrderFromQueue() {
    this.pullNextPlayerOrder();
  }

  getData(): Record<string, any> {
    return {
      orderQueue: this.orderQueue.map((order) => OrderData.mapFromOrderDataClassToRecord(order)),
      // Use explicit null so snapshot serialization cannot drop "no current order" state.
      currentOrder: this.currentOrder ? OrderData.mapFromOrderDataClassToRecord(this.currentOrder) : null,
      memory: Array.from(this.memory.entries()).reduce(
        (obj, [key, value]) => {
          obj[key] = value;
          return obj;
        },
        {} as Record<string, any>
      ),
      status: this.status,
      failedOrders: this.failedOrders.map((order) => OrderData.mapFromOrderDataClassToRecord(order))
    };
  }
  setData(data: Partial<Record<string, any>>, scene: Phaser.Scene): void {
    this.revision += 1;
    this.standingRevision += 1;
    if (data.orderQueue) {
      this.orderQueue = data.orderQueue.map((order: Record<string, any>) =>
        OrderData.mapFromRecordToOrderDataClass(order, scene)
      );
    }
    if (Object.prototype.hasOwnProperty.call(data, "currentOrder")) {
      if (data.currentOrder) {
        this.setCurrentOrder(OrderData.mapFromRecordToOrderDataClass(data.currentOrder, scene));
      } else {
        // Snapshot explicitly says no active order: clear stale local order deterministically.
        this.setCurrentOrder(undefined);
      }
    }
    if (data.memory) {
      this.memory = new Map(Object.entries(data.memory));
    }
    if (data.status) {
      this.status = data.status;
    }
    if (data.failedOrders) {
      this.failedOrders = data.failedOrders.map((order: Record<string, any>) =>
        OrderData.mapFromRecordToOrderDataClass(order, scene)
      );
    }
  }
}
