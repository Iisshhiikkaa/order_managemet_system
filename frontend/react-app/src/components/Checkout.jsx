import { useContext, useState } from "react";
import { api } from "../api";
import { CartContext } from "../context/CartContext";

export default function Checkout({ setStatus }) {
  const { items, total, clear } = useContext(CartContext);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event) => {
    event.preventDefault();
    if (!items.length) {
      setStatus({ message: "Cart is empty", error: true });
      return;
    }

    const formData = new FormData(event.currentTarget);
    const payload = {
      customer_name: formData.get("customer_name"),
      customer_email: formData.get("customer_email"),
      customer_phone: formData.get("customer_phone"),
      shipping_address: formData.get("shipping_address"),
      items: items.map((item) => ({
        product_name: item.product_name,
        quantity: item.quantity,
        unit_price: item.unit_price,
      })),
    };

    setBusy(true);
    try {
      const order = await api.createOrder(payload);
      setStatus({ message: `Order placed: ${order.order_number}`, error: false });
      clear();
      event.currentTarget.reset();
    } catch (error) {
      setStatus({ message: `Order failed: ${error.message}`, error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel checkout" id="checkout">
      <h2>Checkout</h2>
      <form className="checkout-form" onSubmit={onSubmit}>
        <label>
          Name
          <input name="customer_name" required />
        </label>
        <label>
          Email
          <input name="customer_email" type="email" required />
        </label>
        <label>
          Phone
          <input name="customer_phone" required />
        </label>
        <label>
          Address
          <textarea name="shipping_address" required />
        </label>
        <button className="btn" disabled={busy} type="submit">
          {busy ? "Submitting..." : `Place Order ($${total.toFixed(2)})`}
        </button>
      </form>
    </section>
  );
}
