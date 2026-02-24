import { useState } from "react";
import ProductList from "./components/ProductList";
import Cart from "./components/Cart";
import Checkout from "./components/Checkout";
import OrderLookup from "./components/OrderLookup";
import OrdersList from "./components/OrdersList";

export default function App() {
  const [status, setStatus] = useState({ message: "", error: false });

  return (
    <main className="shell">
      <header className="hero">
        <div className="hero-copy">
          <span className="eyebrow">Order Management Suite</span>
          <h1>Order Management</h1>
          <p>Browse products, reserve stock, and place orders with a live inventory view.</p>
        </div>
        <div className="hero-actions">
          <a className="btn ghost" href="/docs" target="_blank" rel="noreferrer">
            API Docs
          </a>
          <a className="btn" href="/health" target="_blank" rel="noreferrer">
            System Health
          </a>
        </div>
      </header>

      {status.message ? (
        <section className={`status ${status.error ? "error" : ""}`}>{status.message}</section>
      ) : null}

      <section className="layout">
        <ProductList setStatus={setStatus} />
        <Cart />
      </section>

      <Checkout setStatus={setStatus} />
      <OrdersList setStatus={setStatus} />
      <OrderLookup setStatus={setStatus} />
    </main>
  );
}
