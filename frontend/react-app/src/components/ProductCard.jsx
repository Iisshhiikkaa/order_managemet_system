import { useContext, useState } from "react";
import { api } from "../api";
import { CartContext } from "../context/CartContext";

export default function ProductCard({ product, onStatus }) {
  const { addItem } = useContext(CartContext);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);

  const reserveAndAdd = async () => {
    const qty = Math.max(1, Number(quantity) || 1);
    setBusy(true);
    try {
      await api.reserveProduct(product.id, qty);
      addItem({
        product_id: product.id,
        product_name: product.name,
        unit_price: product.price,
        quantity: qty,
      });
      onStatus({ message: `Reserved ${qty} of ${product.name} and added to cart`, error: false });
    } catch (error) {
      onStatus({ message: `Reserve failed: ${error.message}`, error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="card">
      <h3>{product.name}</h3>
      <div className="pill-group">
        <span className="pill">SKU {product.sku}</span>
        <span className="pill">{product.category}</span>
      </div>
      <div className="stats">
        <div>
          <span>Price</span>
          <strong>${product.price.toFixed(2)}</strong>
        </div>
        <div>
          <span>Stock</span>
          <strong>{product.stock}</strong>
        </div>
        <div>
          <span>Reserved</span>
          <strong>{product.reserved_quantity}</strong>
        </div>
      </div>
      <div className="row">
        <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        <button className="btn" disabled={busy} onClick={reserveAndAdd}>
          {busy ? "Reserving..." : "Reserve & Add"}
        </button>
      </div>
    </article>
  );
}
