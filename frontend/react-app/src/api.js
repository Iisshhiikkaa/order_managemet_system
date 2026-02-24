export const API_BASE = import.meta.env.VITE_API_BASE || "/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, options);
  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    const detail = typeof payload === "object" && payload?.detail ? payload.detail : payload;
    throw new Error(detail || `Request failed (${response.status})`);
  }

  return payload;
}

export const api = {
  listProducts: ({ skip = 0, limit = 100, q, status, category, lowStockThreshold } = {}) => {
    const params = new URLSearchParams({ skip: String(skip), limit: String(limit) });
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (category) params.set("category", category);
    if (lowStockThreshold !== undefined && lowStockThreshold !== null) {
      params.set("low_stock_threshold", String(lowStockThreshold));
    }
    return request(`/products/?${params.toString()}`);
  },
  reserveProduct: (productId, quantity) =>
    request(`/products/${productId}/reservation?action=reserve&quantity=${quantity}`, { method: "POST" }),
  unreserveProduct: (productId, quantity) =>
    request(`/products/${productId}/reservation?action=unreserve&quantity=${quantity}`, { method: "POST" }),
  uploadProducts: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return request("/products/upload", { method: "POST", body: formData });
  },
  createOrder: (orderPayload) =>
    request("/orders/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(orderPayload),
    }),
  listOrders: ({ skip = 0, limit = 50, status, email, orderNumber } = {}) => {
    const params = new URLSearchParams({ skip: String(skip), limit: String(limit) });
    if (status) params.set("status", status);
    if (email) params.set("email", email);
    if (orderNumber) params.set("order_number", orderNumber);
    return request(`/orders/?${params.toString()}`);
  },
  getOrder: (orderId) => request(`/orders/${orderId}`),
  updateOrderStatus: (orderId, status) => request(`/orders/${orderId}/status/${status}`, { method: "PATCH" }),
  exchangeOrder: (orderId) => request(`/orders/${orderId}/exchange`, { method: "POST" }),
  deleteOrder: (orderId) => request(`/orders/${orderId}`, { method: "DELETE" }),
  getOrdersByEmail: (email) => api.listOrders({ email }),
};
