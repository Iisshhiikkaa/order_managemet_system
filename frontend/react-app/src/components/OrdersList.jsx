import { useEffect, useMemo, useState } from "react";
import { api } from "../api";

const STATUS_OPTIONS = ["pending", "confirmed", "shipped", "delivered", "cancelled", "exchanged"];

export default function OrdersList({ setStatus }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [filter, setFilter] = useState("all");
  const [expanded, setExpanded] = useState({});
  const [details, setDetails] = useState({});
  const [detailsLoadingId, setDetailsLoadingId] = useState(null);

  const filtered = useMemo(() => {
    if (filter === "all") {
      return orders;
    }
    return orders.filter((order) => order.status === filter);
  }, [orders, filter]);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const data = await api.listOrders();
      setOrders(data);
      setStatus({ message: `Loaded ${data.length} orders`, error: false });
    } catch (error) {
      setOrders([]);
      setStatus({ message: `Failed to load orders: ${error.message}`, error: true });
    } finally {
      setLoading(false);
    }
  };

  const updateStatus = async (orderId, status) => {
    setBusyId(orderId);
    try {
      await api.updateOrderStatus(orderId, status);
      setStatus({ message: `Order #${orderId} updated to ${status}`, error: false });
      await loadOrders();
    } catch (error) {
      setStatus({ message: `Update failed: ${error.message}`, error: true });
    } finally {
      setBusyId(null);
    }
  };

  const requestExchange = async (orderId) => {
    setBusyId(orderId);
    try {
      await api.exchangeOrder(orderId);
      setStatus({ message: `Exchange requested for order #${orderId}`, error: false });
      await loadOrders();
    } catch (error) {
      setStatus({ message: `Exchange failed: ${error.message}`, error: true });
    } finally {
      setBusyId(null);
    }
  };

  const deleteOrder = async (orderId) => {
    if (!window.confirm("Delete this order?")) {
      return;
    }
    setBusyId(orderId);
    try {
      await api.deleteOrder(orderId);
      setStatus({ message: `Order #${orderId} deleted`, error: false });
      setOrders((prev) => prev.filter((order) => order.id !== orderId));
    } catch (error) {
      setStatus({ message: `Delete failed: ${error.message}`, error: true });
    } finally {
      setBusyId(null);
    }
  };

  const toggleItems = async (orderId) => {
    const isOpen = !!expanded[orderId];
    if (isOpen) {
      setExpanded((prev) => ({ ...prev, [orderId]: false }));
      return;
    }

    setExpanded((prev) => ({ ...prev, [orderId]: true }));
    if (details[orderId]) {
      return;
    }

    setDetailsLoadingId(orderId);
    try {
      const data = await api.getOrder(orderId);
      setDetails((prev) => ({ ...prev, [orderId]: data }));
    } catch (error) {
      setStatus({ message: `Failed to load items: ${error.message}`, error: true });
    } finally {
      setDetailsLoadingId(null);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  return (
    <section className="panel orders">
      <div className="panel-head">
        <div>
          <h2>Orders</h2>
          <p className="muted">Placed orders with CRUD actions.</p>
        </div>
        <div className="panel-actions">
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All statuses</option>
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
          <button className="btn ghost" type="button" onClick={loadOrders}>
            Refresh
          </button>
        </div>
      </div>
      {loading ? <div>Loading orders...</div> : null}
      {!loading && !filtered.length ? <div>No orders found.</div> : null}
      <div className="table">
        {filtered.map((order) => (
          <div key={order.id} className="table-row">
            <div className="table-row-main">
              <div>
                <strong>{order.order_number}</strong>
                <div className="muted">{order.customer_name}</div>
                <div className="muted">{order.customer_email}</div>
              </div>
              <div className="table-meta">
                <div className="pill">{order.status}</div>
                <div className="muted">${order.total_amount.toFixed(2)}</div>
                <div className="muted">{new Date(order.created_at).toLocaleString()}</div>
              </div>
              <div className="table-actions">
                <button
                  className="btn ghost"
                  type="button"
                  onClick={() => toggleItems(order.id)}
                  disabled={detailsLoadingId === order.id}
                >
                  {expanded[order.id] ? "Hide Items" : "View Items"}
                </button>
                {order.status === "delivered" ? (
                  <button
                    className="btn ghost"
                    type="button"
                    onClick={() => requestExchange(order.id)}
                    disabled={busyId === order.id}
                  >
                    Exchange
                  </button>
                ) : null}
                <select
                  value={order.status}
                  onChange={(e) => updateStatus(order.id, e.target.value)}
                  disabled={busyId === order.id || order.status === "delivered"}
                >
                  {STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
                <button
                  className="btn danger"
                  type="button"
                  onClick={() => deleteOrder(order.id)}
                  disabled={busyId === order.id || order.status === "delivered"}
                >
                  Delete
                </button>
              </div>
            </div>
            {expanded[order.id] ? (
              <div className="order-items">
                {detailsLoadingId === order.id ? (
                  <div>Loading items...</div>
                ) : details[order.id]?.items?.length ? (
                  <div className="order-items-grid">
                    {details[order.id].items.map((item) => (
                      <div key={item.id} className="order-item">
                        <div className="order-item-name">{item.product_name}</div>
                        <div className="muted">
                          {item.quantity} x ${item.unit_price.toFixed(2)}
                        </div>
                        <div className="order-item-total">${item.total_price.toFixed(2)}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="muted">No items for this order.</div>
                )}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
