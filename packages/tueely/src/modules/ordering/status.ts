// An order's statuses, and how it moves from one to the next.

export type OrderStatus = "pending_payment" | "new" | "accepted" | "ready" | "out_for_delivery" | "completed" | "cancelled" | "expired";
/** How it gets to the customer. "shipping" is by post or courier; "delivery" is brought by the business, or by someone it asks to. */
export type Fulfillment = "pickup" | "delivery" | "shipping" | "counter";
export type Channel = "online" | "counter";

export const ORDER_STATUSES: readonly OrderStatus[] = ["pending_payment", "new", "accepted", "ready", "out_for_delivery", "completed", "cancelled", "expired"];

/** Orders the kitchen or the shop floor is working on. */
export const ACTIVE_STATUSES: readonly OrderStatus[] = ["new", "accepted", "ready", "out_for_delivery"];

/** Orders that count as sales. */
export const SALE_STATUSES: readonly OrderStatus[] = ["new", "accepted", "ready", "out_for_delivery", "completed"];

/** What staff can move an order to next. A parcel is done once it's sent. */
export function nextStatuses(status: OrderStatus, fulfillment: Fulfillment): OrderStatus[] {
  switch (status) {
    case "new":
      return ["accepted"];
    case "accepted":
      return [fulfillment === "shipping" ? "completed" : fulfillment === "delivery" ? "out_for_delivery" : "ready"];
    case "ready":
    case "out_for_delivery":
      return ["completed"];
    default:
      return [];
  }
}

/** The steps the customer sees on the order's page. */
export function progressSteps(fulfillment: Fulfillment): OrderStatus[] {
  if (fulfillment === "shipping") return ["new", "accepted", "completed"];
  return fulfillment === "delivery" ? ["new", "accepted", "out_for_delivery", "completed"] : ["new", "accepted", "ready", "completed"];
}

/** Whether an order can still be cancelled. */
export function isCancellable(status: OrderStatus): boolean {
  return status === "pending_payment" || ACTIVE_STATUSES.includes(status);
}
