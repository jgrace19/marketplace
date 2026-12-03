import { useEffect, useState } from "react";
import {
  ORDER_STAGES,
  clampStageIndex,
  countOrderItems,
  formatOrderDate,
  getOrderStage,
  getRemainingStageMs,
  isOrderInProgress,
  shortSessionRef
} from "./orders";

function currency(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD"
  }).format(value || 0);
}

function summarizeItems(items) {
  if (!items || items.length === 0) {
    return "No line items recorded";
  }
  const preview = items
    .slice(0, 3)
    .map((item) => `${item.name}${item.quantity > 1 ? ` ×${item.quantity}` : ""}`)
    .join(", ");
  return items.length > 3 ? `${preview} +${items.length - 3} more` : preview;
}

export function OrderStatusStepper({ order, now, onAdvanceStage }) {
  const activeIndex = clampStageIndex(order.stageIndex);
  const currentStage = getOrderStage(order);
  const inProgress = isOrderInProgress(order);
  const remainingSeconds = Math.max(1, Math.ceil(getRemainingStageMs(order, now) / 1000));

  return (
    <div className="orderTracker" aria-label={`Order status: ${currentStage.label}`}>
      <ol className="orderStepper">
        {ORDER_STAGES.map((stage, index) => {
          const isCompleted = index < activeIndex || (!inProgress && index === activeIndex);
          const isCurrent = inProgress && index === activeIndex;
          const stepState = isCompleted
            ? "completed"
            : isCurrent
              ? "current"
              : "upcoming";

          return (
            <li
              key={stage.id}
              className={`orderStep orderStep-${stepState}`}
              aria-current={isCurrent ? "step" : undefined}
            >
              <div className="orderStepIndicatorRow">
                <span className="orderStepDot" aria-hidden="true">
                  {isCompleted ? "✓" : index + 1}
                </span>
                {index < ORDER_STAGES.length - 1 ? (
                  <span
                    className={`orderStepConnector ${
                      index < activeIndex ? "orderStepConnectorFilled" : ""
                    }`}
                    aria-hidden="true"
                  />
                ) : null}
              </div>
              <span className="orderStepLabel">{stage.label}</span>
            </li>
          );
        })}
      </ol>

      <div className="orderTrackerFooter">
        <p className="orderTrackerDescription">{currentStage.description}</p>
        {inProgress ? (
          <div className="orderTrackerMeta">
            <span className="orderTrackerCountdown">Next update in {remainingSeconds}s</span>
            <button
              type="button"
              className="advanceStageBtn"
              onClick={(event) => {
                event.stopPropagation();
                onAdvanceStage(order.sessionId);
              }}
            >
              Advance stage
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function OrdersPage({
  orders,
  selectedOrderId,
  onSelectOrder,
  onAdvanceStage,
  onBrowseStores,
  onBack,
  backLabel
}) {
  const [now, setNow] = useState(() => Date.now());
  const hasInProgress = orders.some(isOrderInProgress);

  useEffect(() => {
    if (!hasInProgress) {
      return undefined;
    }
    setNow(Date.now());
    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [hasInProgress]);

  const selectedOrder = selectedOrderId
    ? orders.find((order) => order.sessionId === selectedOrderId) || null
    : null;

  if (selectedOrder) {
    const stage = getOrderStage(selectedOrder);
    const inProgress = isOrderInProgress(selectedOrder);
    const itemCount = countOrderItems(selectedOrder);

    return (
      <section className="ordersPage">
        <div className="ordersTopBar">
          <button
            type="button"
            className="navLink"
            onClick={() => onSelectOrder(null)}
          >
            ← All orders
          </button>
          <span className="orderRef">Order {shortSessionRef(selectedOrder.sessionId)}</span>
        </div>

        <article className="orderDetailCard">
          <header className="orderDetailHeader">
            <div>
              <h2>{selectedOrder.storeName}</h2>
              <p className="orderMetaLine">
                {formatOrderDate(selectedOrder.createdAt)}
                {itemCount > 0 ? ` · ${itemCount} item${itemCount === 1 ? "" : "s"}` : ""}
              </p>
            </div>
            <div className="orderDetailHeaderRight">
              <span
                className={`orderStatusBadge ${
                  inProgress ? "orderStatusInProgress" : "orderStatusDelivered"
                }`}
              >
                {inProgress ? <span className="orderLiveDot" aria-hidden="true" /> : null}
                {stage.label}
              </span>
              <strong className="orderDetailTotal">{currency(selectedOrder.total)}</strong>
            </div>
          </header>

          <OrderStatusStepper
            order={selectedOrder}
            now={now}
            onAdvanceStage={onAdvanceStage}
          />

          <div className="orderItemsSection">
            <h3>Items in this order</h3>
            {selectedOrder.items.length === 0 ? (
              <p className="ordersEmptyText">No line item details were captured for this order.</p>
            ) : (
              <ul className="orderDetailItems">
                {selectedOrder.items.map((item) => (
                  <li key={item.id} className="orderDetailItem">
                    {item.image_url ? (
                      <img src={item.image_url} alt="" className="orderDetailThumb" />
                    ) : (
                      <div className="orderDetailThumbPlaceholder" />
                    )}
                    <div className="orderDetailItemBody">
                      <span className="orderDetailItemName">{item.name}</span>
                      <span className="orderDetailItemUnit">
                        {currency(item.price)} each · Qty {item.quantity}
                      </span>
                    </div>
                    <strong className="orderDetailItemSubtotal">
                      {currency(item.price * item.quantity)}
                    </strong>
                  </li>
                ))}
              </ul>
            )}

            <div className="orderDetailSummary">
              <span>
                Total ({itemCount} item{itemCount === 1 ? "" : "s"})
              </span>
              <strong>{currency(selectedOrder.total)}</strong>
            </div>
          </div>
        </article>
      </section>
    );
  }

  const activeCount = orders.filter(isOrderInProgress).length;

  return (
    <section className="ordersPage">
      <header className="ordersHeader">
        <div>
          <h2>Orders</h2>
          <p className="ordersSubhead">
            {orders.length === 0
              ? "Your completed grocery orders and live delivery status will appear here."
              : activeCount > 0
                ? `${activeCount} active order${activeCount === 1 ? "" : "s"} in progress · ${orders.length} total`
                : `${orders.length} completed order${orders.length === 1 ? "" : "s"}`}
          </p>
        </div>
        <button type="button" className="navLink" onClick={onBack}>
          {backLabel}
        </button>
      </header>

      {orders.length === 0 ? (
        <div className="ordersEmptyCard">
          <h3>No orders yet</h3>
          <p className="ordersEmptyText">
            Complete a checkout from any store to track your delivery and view past receipts.
          </p>
          <button type="button" className="checkoutBtn ordersEmptyBtn" onClick={onBrowseStores}>
            Browse stores
          </button>
        </div>
      ) : (
        <ul className="ordersList">
          {orders.map((order) => {
            const stage = getOrderStage(order);
            const inProgress = isOrderInProgress(order);
            const itemCount = countOrderItems(order);

            return (
              <li key={order.sessionId} className="orderCard">
                <div className="orderCardHeader">
                  <div className="orderCardHeading">
                    <h3>{order.storeName}</h3>
                    <p className="orderMetaLine">
                      {formatOrderDate(order.createdAt)}
                      {itemCount > 0 ? ` · ${itemCount} item${itemCount === 1 ? "" : "s"}` : ""}
                    </p>
                  </div>
                  <div className="orderCardRight">
                    <span
                      className={`orderStatusBadge ${
                        inProgress ? "orderStatusInProgress" : "orderStatusDelivered"
                      }`}
                    >
                      {inProgress ? <span className="orderLiveDot" aria-hidden="true" /> : null}
                      {stage.label}
                    </span>
                    <strong className="orderCardTotal">{currency(order.total)}</strong>
                  </div>
                </div>

                {inProgress ? (
                  <OrderStatusStepper
                    order={order}
                    now={now}
                    onAdvanceStage={onAdvanceStage}
                  />
                ) : null}

                <div className="orderCardFooter">
                  <p className="orderCardPreview">{summarizeItems(order.items)}</p>
                  <button
                    type="button"
                    className="orderDetailsBtn"
                    onClick={() => onSelectOrder(order.sessionId)}
                  >
                    View details
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
