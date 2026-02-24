import { useContext } from "react";
import { CartContext } from "../context/CartContext";

export default function Cart() {
  const { items, changeQty, removeItem, total } = useContext(CartContext);

  return (
    <aside className="panel side cart-panel">
      <h2>Cart</h2>
      {!items.length ? <div className="empty">Cart is empty</div> : null}
      <div className="stack">
        {items.map((item, index) => (
          <div key={`${item.product_id}-${index}`} className="cart-item">
            <div>
              <strong>{item.product_name}</strong>
            </div>
            <div className="muted">
              {item.quantity} x ${item.unit_price.toFixed(2)} = ${(item.quantity * item.unit_price).toFixed(2)}
            </div>
            <div className="row">
              <button className="btn ghost" onClick={() => changeQty(index, item.quantity - 1)}>
                -
              </button>
              <button className="btn ghost" onClick={() => changeQty(index, item.quantity + 1)}>
                +
              </button>
              <button className="btn danger" onClick={() => removeItem(index)}>
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="total-row">
        <span>Total</span>
        <strong>${total.toFixed(2)}</strong>
      </div>
      <div className="row">
        <a className="btn" href="#checkout">
          Place Order
        </a>
      </div>
    </aside>
  );
}
