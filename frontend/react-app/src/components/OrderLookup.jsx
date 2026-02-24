import { useState } from "react";
import { api } from "../api";

export default function OrderLookup({ setStatus }) {
  const [orderNumber, setOrderNumber] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [emailResult, setEmailResult] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);

  const onSubmit = async (event) => {
    event.preventDefault();
    const value = orderNumber.trim();
    if (!value) {
      return;
    }

    setBusy(true);
    setResult("Loading...");
    try {
      const order = await api.getOrder(value);
      setResult(JSON.stringify(order, null, 2));
      setStatus({ message: `Order ${value} loaded`, error: false });
    } catch (error) {
      setResult(`Lookup failed: ${error.message}`);
      setStatus({ message: `Order lookup failed: ${error.message}`, error: true });
    } finally {
      setBusy(false);
    }
  };

  const onEmailSubmit = async (event) => {
    event.preventDefault();
    const value = email.trim();
    if (!value) {
      return;
    }

    setEmailBusy(true);
    setEmailResult("Loading...");
    try {
      const orders = await api.getOrdersByEmail(value);
      setEmailResult(JSON.stringify(orders, null, 2));
      setStatus({ message: `Orders for ${value} loaded`, error: false });
    } catch (error) {
      setEmailResult(`Lookup failed: ${error.message}`);
      setStatus({ message: `Email lookup failed: ${error.message}`, error: true });
    } finally {
      setEmailBusy(false);
    }
  };

  return (
    <section className="panel lookup">
      <h2>Find Order</h2>
      <form className="lookup-form" onSubmit={onSubmit}>
        <input
          name="order_number"
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          placeholder="Enter order number"
          required
        />
        <button className="btn ghost" type="submit" disabled={busy}>
          {busy ? "Finding..." : "Find"}
        </button>
      </form>
      <pre className="result">{result}</pre>
      <form className="lookup-form" onSubmit={onEmailSubmit}>
        <input
          name="order_email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Search by customer email"
          required
        />
        <button className="btn ghost" type="submit" disabled={emailBusy}>
          {emailBusy ? "Searching..." : "Search Email"}
        </button>
      </form>
      <pre className="result">{emailResult}</pre>
    </section>
  );
}
