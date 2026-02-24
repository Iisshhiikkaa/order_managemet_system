const API_BASE = "/api";

const state = {
  products: [],
  filteredProducts: [],
  cart: [],
  orders: [],
  orderDetails: {},
  expandedOrders: {},
  orderDetailsLoadingId: null,
};

const productsGrid = document.getElementById("productsGrid");
const cartItems = document.getElementById("cartItems");
const cartTotal = document.getElementById("cartTotal");
const statusBox = document.getElementById("statusBox");
const searchInput = document.getElementById("searchInput");
const bulkFile = document.getElementById("bulkFile");
const bulkUploadBtn = document.getElementById("bulkUploadBtn");
const checkoutForm = document.getElementById("checkoutForm");
const lookupForm = document.getElementById("lookupForm");
const lookupResult = document.getElementById("lookupResult");
const lookupEmailForm = document.getElementById("lookupEmailForm");
const lookupEmailResult = document.getElementById("lookupEmailResult");
const ordersList = document.getElementById("ordersList");
const ordersFilter = document.getElementById("ordersFilter");
const ordersRefresh = document.getElementById("ordersRefresh");

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const data = isJson ? await res.json() : await res.text();

  if (!res.ok) {
    const detail = typeof data === "object" && data?.detail ? data.detail : data;
    throw new Error(detail || `Request failed with status ${res.status}`);
  }

  // Show a success status for non-GET requests (use server message when available)
  try {
    const method = (options.method || "GET").toUpperCase();
    if (method !== "GET") {
      let msg = "Success";
      if (isJson && data) {
        if (typeof data === "object" && data.message) msg = data.message;
        else if (typeof data === "object" && data.order_number) msg = `Order placed: ${data.order_number}`;
        else if (typeof data === "object" && data.uploaded_file && data.uploaded_file.filename) msg = `Uploaded ${data.uploaded_file.filename}`;
      }
      showStatus(msg);
    }
  } catch (e) {
    /* ignore status display errors */
  }

  return data;
}

const api = {
  listProducts: ({ q } = {}) => {
    const params = new URLSearchParams({ skip: "0", limit: "100" });
    if (q) params.set("q", q);
    return request(`/products/?${params.toString()}`);
  },
  reserveProduct: (id, quantity) =>
    request(`/products/${id}/reservation?action=reserve&quantity=${quantity}`, { method: "POST" }),
  unreserveProduct: (id, quantity) =>
    request(`/products/${id}/reservation?action=unreserve&quantity=${quantity}`, { method: "POST" }),
  uploadProducts: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return request("/products/upload", { method: "POST", body: formData });
  },
  createOrder: (payload) =>
    request("/orders/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  listOrders: ({ status, email, orderNumber } = {}) => {
    const params = new URLSearchParams({ skip: "0", limit: "50" });
    if (status && status !== "all") params.set("status", status);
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

function showStatus(message, isError = false) {
  statusBox.textContent = message;
  statusBox.classList.remove("hidden");
  statusBox.classList.toggle("error", isError);
}

function clearStatus() {
  statusBox.classList.add("hidden");
  statusBox.classList.remove("error");
  statusBox.textContent = "";
}

function toMoney(v) {
  return `$${Number(v).toFixed(2)}`;
}

function computeTotal() {
  return state.cart.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
}

function addToCart(product, quantity) {
  const idx = state.cart.findIndex((x) => x.product_id === product.id);
  if (idx >= 0) {
    state.cart[idx].quantity += quantity;
  } else {
    state.cart.push({
      product_id: product.id,
      product_name: product.name,
      unit_price: product.price,
      quantity,
    });
  }
  renderCart();
}

function updateCartQty(index, nextQty) {
  if (nextQty <= 0) {
    state.cart.splice(index, 1);
  } else {
    state.cart[index].quantity = nextQty;
  }
  renderCart();
}

function renderCart() {
  if (!state.cart.length) {
    cartItems.innerHTML = "<em>Cart is empty</em>";
    cartTotal.textContent = toMoney(0);
    return;
  }

  cartItems.innerHTML = state.cart
    .map(
      (it, idx) => `
      <div class="cart-item">
        <div><strong>${it.product_name}</strong></div>
        <div class="muted">${it.quantity} x ${toMoney(it.unit_price)} = ${toMoney(it.quantity * it.unit_price)}</div>
        <div class="row">
          <button class="btn ghost" data-action="minus" data-index="${idx}">-</button>
          <button class="btn ghost" data-action="plus" data-index="${idx}">+</button>
          <button class="btn danger" data-action="remove" data-index="${idx}">Remove</button>
        </div>
      </div>
    `
    )
    .join("");

  cartTotal.textContent = toMoney(computeTotal());
}

function renderProducts() {
  if (!state.filteredProducts.length) {
    productsGrid.innerHTML = "<em>No products found.</em>";
    return;
  }

  productsGrid.innerHTML = state.filteredProducts
    .map(
      (p) => `
      <article class="card" data-id="${p.id}">
        <h3>${p.name}</h3>
        <div class="muted">SKU: ${p.sku}</div>
        <div class="muted">Category: ${p.category}</div>
        <div class="row"><span>Price</span><strong>${toMoney(p.price)}</strong></div>
        <div class="row"><span>Stock</span><strong>${p.stock}</strong></div>
        <div class="row"><span>Reserved</span><strong>${p.reserved_quantity}</strong></div>
        <div class="row">
          <input type="number" min="1" value="1" class="qty-input" />
          <button class="btn" data-action="reserve">Reserve & Add</button>
        </div>
      </article>
    `
    )
    .join("");
}

function renderOrders(list) {
  if (!ordersList) {
    return;
  }

  if (!list.length) {
    ordersList.innerHTML = "<em>No orders found.</em>";
    return;
  }

  ordersList.innerHTML = list
    .map((order) => {
      const expanded = !!state.expandedOrders[order.id];
      const detail = state.orderDetails[order.id];
      const loadingItems = state.orderDetailsLoadingId === order.id;
      let itemsHtml = "";

      if (expanded) {
        if (loadingItems) {
          itemsHtml = '<div class="order-items"><div>Loading items...</div></div>';
        } else if (detail && detail.items && detail.items.length) {
          const rows = detail.items
            .map(
              (item) => `
              <div class="order-item">
                <div class="order-item-name">${item.product_name}</div>
                <div class="muted">${item.quantity} x $${Number(item.unit_price).toFixed(2)}</div>
                <div class="order-item-total">$${Number(item.total_price).toFixed(2)}</div>
              </div>
            `
            )
            .join("");
          itemsHtml = `<div class="order-items"><div class="order-items-grid">${rows}</div></div>`;
        } else {
          itemsHtml = '<div class="order-items"><div class="muted">No items for this order.</div></div>';
        }
      }

      return `
      <div class="table-row">
        <div class="table-row-main">
          <div>
            <strong>${order.order_number}</strong>
            <div class="muted">${order.customer_name}</div>
            <div class="muted">${order.customer_email}</div>
          </div>
          <div class="table-meta">
            <div class="pill">${order.status}</div>
            <div class="muted">$${order.total_amount.toFixed(2)}</div>
            <div class="muted">${new Date(order.created_at).toLocaleString()}</div>
          </div>
          <div class="table-actions">
            <button class="btn ghost" data-action="items" data-id="${order.id}">
              ${expanded ? "Hide Items" : "View Items"}
            </button>
            <select data-action="status" data-id="${order.id}">
            <option value="pending" ${order.status === "pending" ? "selected" : ""}>pending</option>
            <option value="confirmed" ${order.status === "confirmed" ? "selected" : ""}>confirmed</option>
            <option value="shipped" ${order.status === "shipped" ? "selected" : ""}>shipped</option>
            <option value="delivered" ${order.status === "delivered" ? "selected" : ""}>delivered</option>
            <option value="cancelled" ${order.status === "cancelled" ? "selected" : ""}>cancelled</option>
            <option value="exchanged" ${order.status === "exchanged" ? "selected" : ""}>exchanged</option>
          </select>
          ${
            order.status === "delivered"
              ? `<button class="btn ghost" data-action="exchange" data-id="${order.id}">Exchange</button>`
              : ""
          }
          <button class="btn danger" data-action="delete" data-id="${order.id}">Delete</button>
        </div>
        </div>
        ${itemsHtml}
      </div>
    `;
    })
    .join("");
}

async function loadOrders() {
  if (!ordersList) {
    return;
  }

  ordersList.innerHTML = "Loading orders...";
  try {
    const filter = ordersFilter?.value || "all";
    const orders = await api.listOrders({ status: filter });
    state.orders = orders;
    const filtered = filter === "all" ? orders : orders.filter((order) => order.status === filter);
    renderOrders(filtered);
  } catch (err) {
    ordersList.innerHTML = "";
    showStatus(`Failed to load orders: ${err.message}`, true);
  }
}

async function loadProducts() {
  clearStatus();
  productsGrid.innerHTML = "Loading products...";
  try {
    const q = searchInput.value.trim();
    const products = await api.listProducts({ q: q || undefined });
    state.products = products;
    state.filteredProducts = products;
    renderProducts();
    showStatus(`Loaded ${products.length} products`);
  } catch (err) {
    productsGrid.innerHTML = "";
    showStatus(`Failed to load products: ${err.message}`, true);
  }
}

productsGrid.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) {
    return;
  }

  if (target.dataset.action !== "reserve") {
    return;
  }

  const card = target.closest("[data-id]");
  if (!card) {
    return;
  }

  const productId = Number(card.getAttribute("data-id"));
  const qtyInput = card.querySelector(".qty-input");
  const quantity = Math.max(1, Number(qtyInput?.value || 1));
  const product = state.filteredProducts.find((p) => p.id === productId);

  if (!product) {
    showStatus("Product not found", true);
    return;
  }

  try {
    await api.reserveProduct(productId, quantity);
    addToCart(product, quantity);
    showStatus(`Reserved ${quantity} of ${product.name} and added to cart.`);
    await loadProducts();
  } catch (err) {
    showStatus(`Reserve failed: ${err.message}`, true);
  }
});

cartItems.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) {
    return;
  }

  const action = target.dataset.action;
  const index = Number(target.dataset.index);

  if (Number.isNaN(index)) {
    return;
  }

  if (action === "plus") {
    updateCartQty(index, state.cart[index].quantity + 1);
  }
  if (action === "minus") {
    updateCartQty(index, state.cart[index].quantity - 1);
  }
  if (action === "remove") {
    updateCartQty(index, 0);
  }
});

checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.cart.length) {
    showStatus("Cart is empty", true);
    return;
  }

  const fd = new FormData(checkoutForm);
  const payload = {
    customer_name: fd.get("customer_name"),
    customer_email: fd.get("customer_email"),
    customer_phone: fd.get("customer_phone"),
    shipping_address: fd.get("shipping_address"),
    items: state.cart.map((x) => ({
      product_name: x.product_name,
      quantity: x.quantity,
      unit_price: x.unit_price,
    })),
  };

  try {
    const data = await api.createOrder(payload);
    showStatus(`Order placed: ${data.order_number}`);
    state.cart = [];
    renderCart();
    checkoutForm.reset();
  } catch (err) {
    showStatus(`Order failed: ${err.message}`, true);
  }
});

lookupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const fd = new FormData(lookupForm);
  const orderNumber = String(fd.get("order_number") || "").trim();
  if (!orderNumber) {
    return;
  }

  lookupResult.textContent = "Loading...";
  try {
    const data = await api.getOrder(orderNumber);
    lookupResult.textContent = JSON.stringify(data, null, 2);
  } catch (err) {
    lookupResult.textContent = `Lookup failed: ${err.message}`;
  }
});

if (lookupEmailForm) {
  lookupEmailForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fd = new FormData(lookupEmailForm);
    const email = String(fd.get("order_email") || "").trim();
    if (!email) {
      return;
    }

    lookupEmailResult.textContent = "Loading...";
    try {
      const data = await api.getOrdersByEmail(email);
      lookupEmailResult.textContent = JSON.stringify(data, null, 2);
    } catch (err) {
      lookupEmailResult.textContent = `Lookup failed: ${err.message}`;
    }
  });
}

document.getElementById("reloadBtn").addEventListener("click", loadProducts);
searchInput.addEventListener("input", loadProducts);

if (bulkUploadBtn) {
  bulkUploadBtn.addEventListener("click", async () => {
    const file = bulkFile?.files?.[0];
    if (!file) {
      showStatus("Select an Excel file to upload", true);
      return;
    }
    try {
      const result = await api.uploadProducts(file);
      const created = result?.created?.length ?? 0;
      const skipped = result?.skipped?.length ?? 0;
      const errors = result?.errors?.length ?? 0;
      showStatus(`Bulk upload complete: ${created} created, ${skipped} skipped, ${errors} errors`, errors > 0);
      await loadProducts();
    } catch (err) {
      showStatus(`Bulk upload failed: ${err.message}`, true);
    }
  });
}

renderCart();
loadProducts();
loadOrders();

if (ordersRefresh) {
  ordersRefresh.addEventListener("click", loadOrders);
}

if (ordersFilter) {
  ordersFilter.addEventListener("change", loadOrders);
}

if (ordersList) {
  ordersList.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    const filterValue = ordersFilter?.value || "all";

    if (target.dataset.action === "items") {
      const id = Number(target.dataset.id);
      if (Number.isNaN(id)) {
        return;
      }

      if (state.expandedOrders[id]) {
        state.expandedOrders[id] = false;
        renderOrders(
          filterValue === "all" ? state.orders : state.orders.filter((order) => order.status === filterValue)
        );
        return;
      }

      state.expandedOrders[id] = true;
      if (!state.orderDetails[id]) {
        state.orderDetailsLoadingId = id;
        renderOrders(
          filterValue === "all" ? state.orders : state.orders.filter((order) => order.status === filterValue)
        );
        try {
          const detail = await api.getOrder(id);
          state.orderDetails[id] = detail;
        } catch (err) {
          showStatus(`Failed to load items: ${err.message}`, true);
        } finally {
          state.orderDetailsLoadingId = null;
        }
      }

      renderOrders(
        filterValue === "all" ? state.orders : state.orders.filter((order) => order.status === filterValue)
      );
      return;
    }

    if (target.dataset.action === "exchange") {
      const id = Number(target.dataset.id);
      if (Number.isNaN(id)) {
        return;
      }
      if (!window.confirm("Request exchange for this order?")) {
        return;
      }
      try {
        await api.exchangeOrder(id);
        await loadOrders();
      } catch (err) {
        showStatus(`Exchange failed: ${err.message}`, true);
      }
      return;
    }

    if (target.dataset.action === "delete") {
      const id = Number(target.dataset.id);
      if (!Number.isNaN(id) && window.confirm("Delete this order?")) {
        try {
          await api.deleteOrder(id);
          await loadOrders();
        } catch (err) {
          showStatus(`Delete failed: ${err.message}`, true);
        }
      }
    }
  });

  ordersList.addEventListener("change", async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) {
      return;
    }

    if (target.dataset.action === "status") {
      const id = Number(target.dataset.id);
      const status = target.value;
      if (!Number.isNaN(id)) {
        try {
          await api.updateOrderStatus(id, status);
          await loadOrders();
        } catch (err) {
          showStatus(`Update failed: ${err.message}`, true);
        }
      }
    }
  });
}
