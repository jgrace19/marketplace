export const ORDERS_STORAGE_KEY = "freshcart-orders";
export const PENDING_CHECKOUT_STORAGE_KEY = "freshcart-pending-checkout";
export const STAGE_DURATION_MS = 12000;

export const ORDER_STAGES = [
  {
    id: "placed",
    label: "Placed",
    description: "We received your order and sent it to the store."
  },
  {
    id: "shopping",
    label: "Shopping",
    description: "Your shopper is picking out your items."
  },
  {
    id: "on_the_way",
    label: "On the way",
    description: "Your order is out for delivery."
  },
  {
    id: "delivered",
    label: "Delivered",
    description: "Your groceries have been delivered."
  }
];

export const FINAL_STAGE_INDEX = ORDER_STAGES.length - 1;

export function clampStageIndex(index) {
  if (!Number.isFinite(index)) {
    return 0;
  }
  return Math.max(0, Math.min(FINAL_STAGE_INDEX, Math.floor(index)));
}

export function getOrderStage(order) {
  return ORDER_STAGES[clampStageIndex(order?.stageIndex ?? 0)];
}

export function isOrderInProgress(order) {
  return clampStageIndex(order?.stageIndex ?? 0) < FINAL_STAGE_INDEX;
}

export function normalizeOrderItem(item) {
  if (!item || typeof item !== "object") {
    return null;
  }
  const id = String(item.id || "").trim();
  const name = String(item.name || "").trim();
  if (!id && !name) {
    return null;
  }
  const price = Number(item.price);
  const quantity = Number(item.quantity);
  return {
    id: id || name,
    name: name || id,
    price: Number.isFinite(price) && price >= 0 ? price : 0,
    quantity: Number.isFinite(quantity) && quantity >= 1 ? Math.floor(quantity) : 1,
    image_url: typeof item.image_url === "string" ? item.image_url : ""
  };
}

export function normalizeOrder(raw, fallbackSessionId = "") {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const sessionId = String(raw.sessionId || raw.session_id || fallbackSessionId || "").trim();
  if (!sessionId) {
    return null;
  }

  const items = Array.isArray(raw.items)
    ? raw.items.map(normalizeOrderItem).filter(Boolean)
    : [];
  const computedTotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const parsedTotal = Number(raw.total);
  const total = Number.isFinite(parsedTotal) && parsedTotal >= 0 ? parsedTotal : computedTotal;

  const parsedCreatedAt = Number(raw.createdAt);
  const createdAt = Number.isFinite(parsedCreatedAt) && parsedCreatedAt > 0 ? parsedCreatedAt : Date.now();
  const stageIndex = clampStageIndex(Number(raw.stageIndex ?? 0));
  const parsedStageUpdatedAt = Number(raw.stageUpdatedAt);
  const stageUpdatedAt =
    Number.isFinite(parsedStageUpdatedAt) && parsedStageUpdatedAt > 0
      ? parsedStageUpdatedAt
      : createdAt;

  return {
    sessionId,
    storeId: String(raw.storeId || raw.store_id || "").trim(),
    storeName: String(raw.storeName || raw.store_name || "FreshCart").trim() || "FreshCart",
    items,
    total,
    createdAt,
    stageIndex,
    stageUpdatedAt
  };
}

export function normalizeOrdersMap(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const normalized = {};
  for (const [key, entry] of Object.entries(raw)) {
    const order = normalizeOrder(entry, key);
    if (order) {
      normalized[order.sessionId] = order;
    }
  }
  return normalized;
}

export function createOrderRecord({
  sessionId,
  storeId = "",
  storeName = "FreshCart",
  items = [],
  total,
  now = Date.now()
}) {
  const normalizedItems = Array.isArray(items)
    ? items.map(normalizeOrderItem).filter(Boolean)
    : [];
  const fallbackTotal = normalizedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const resolvedTotal =
    typeof total === "number" && Number.isFinite(total) && total >= 0 ? total : fallbackTotal;

  return {
    sessionId: String(sessionId).trim(),
    storeId: String(storeId || "").trim(),
    storeName: String(storeName || storeId || "FreshCart").trim() || "FreshCart",
    items: normalizedItems,
    total: resolvedTotal,
    createdAt: now,
    stageIndex: 0,
    stageUpdatedAt: now
  };
}

export function advanceDueOrders(ordersMap, now = Date.now()) {
  let changed = false;
  const next = {};

  for (const [sessionId, order] of Object.entries(ordersMap || {})) {
    const currentStage = clampStageIndex(order.stageIndex);
    if (currentStage >= FINAL_STAGE_INDEX) {
      next[sessionId] = order;
      continue;
    }

    const elapsed = now - order.stageUpdatedAt;
    if (elapsed >= STAGE_DURATION_MS) {
      const steps = Math.floor(elapsed / STAGE_DURATION_MS);
      const nextStage = Math.min(FINAL_STAGE_INDEX, currentStage + steps);
      const nextUpdatedAt =
        nextStage >= FINAL_STAGE_INDEX
          ? now
          : order.stageUpdatedAt + steps * STAGE_DURATION_MS;
      next[sessionId] = {
        ...order,
        stageIndex: nextStage,
        stageUpdatedAt: nextUpdatedAt
      };
      changed = true;
    } else {
      next[sessionId] = order;
    }
  }

  return { orders: changed ? next : ordersMap, changed };
}

export function advanceOrderStage(ordersMap, sessionId, now = Date.now()) {
  const existing = ordersMap?.[sessionId];
  if (!existing) {
    return ordersMap;
  }
  const currentStage = clampStageIndex(existing.stageIndex);
  if (currentStage >= FINAL_STAGE_INDEX) {
    return ordersMap;
  }
  return {
    ...ordersMap,
    [sessionId]: {
      ...existing,
      stageIndex: currentStage + 1,
      stageUpdatedAt: now
    }
  };
}

export function getRemainingStageMs(order, now = Date.now()) {
  if (!isOrderInProgress(order)) {
    return 0;
  }
  const remaining = STAGE_DURATION_MS - (now - order.stageUpdatedAt);
  return Math.max(0, remaining);
}

export function sortOrdersNewestFirst(ordersMap) {
  return Object.values(ordersMap || {}).sort((a, b) => b.createdAt - a.createdAt);
}

export function countOrderItems(order) {
  return (order?.items || []).reduce((sum, item) => sum + (item.quantity || 0), 0);
}

export function formatOrderDate(timestamp) {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit"
    }).format(new Date(timestamp));
  } catch {
    return "";
  }
}

export function shortSessionRef(sessionId) {
  const cleaned = String(sessionId || "").trim();
  if (cleaned.length <= 12) {
    return cleaned;
  }
  return `#${cleaned.slice(-8).toUpperCase()}`;
}
