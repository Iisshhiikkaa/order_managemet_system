from sqlalchemy.orm import Session
from sqlalchemy import desc, func
from src.database.models import Order, OrderItem, OrderStatus, Product, ReserveStatus
from src.module.order.order_dto import (
    OrderCreateDTO,
    OrderUpdateDTO,
    OrderResponseDTO,
    OrderListResponseDTO,
)
from datetime import datetime
import uuid


class OrderService:
    @staticmethod
    def create_order(db: Session, order_data: OrderCreateDTO) -> Order:
        order_number = f"ORD-{str(uuid.uuid4())[:8].upper()}"

        total_amount = sum(
            item.quantity * item.unit_price for item in order_data.items
        )

        new_order = Order(
            order_number=order_number,
            customer_name=order_data.customer_name,
            customer_email=order_data.customer_email,
            customer_phone=order_data.customer_phone,
            shipping_address=order_data.shipping_address,
            total_amount=total_amount,
        )

        # Validate reserved products and adjust stock/reservations
        db.add(new_order)
        db.flush()

        # Track products modified to refresh later
        modified_products = []

        for item_data in order_data.items:
            # Find product by name
            product = db.query(Product).filter(Product.name == item_data.product_name).first()
            if not product:
                raise ValueError(f"Product not found: {item_data.product_name}")

            # If product has reservations, consume reserved quantity first
            if product.reserve_status in (ReserveStatus.RESERVED, ReserveStatus.PARTIALLY_RESERVED):
                if product.reserved_quantity < item_data.quantity:
                    raise ValueError(f"Not enough reserved quantity for product: {product.name}")

                # Consume reserved quantity and reduce stock
                product.reserved_quantity -= item_data.quantity
                product.stock = max(0, product.stock - item_data.quantity)

            else:
                # No reservation: ensure enough stock is available
                if product.stock < item_data.quantity:
                    raise ValueError(f"Not enough stock for product: {product.name}")
                product.stock = max(0, product.stock - item_data.quantity)

            # Recompute reserve_status based on updated quantities
            if product.reserved_quantity == 0:
                product.reserve_status = ReserveStatus.AVAILABLE
            elif product.reserved_quantity >= product.stock:
                product.reserve_status = ReserveStatus.RESERVED
            else:
                product.reserve_status = ReserveStatus.PARTIALLY_RESERVED

            product.updated_at = datetime.utcnow()
            modified_products.append(product)

            order_item = OrderItem(
                order_id=new_order.id,
                product_name=item_data.product_name,
                quantity=item_data.quantity,
                unit_price=item_data.unit_price,
                total_price=item_data.quantity * item_data.unit_price,
            )
            db.add(order_item)

        # Commit the order and product updates together
        db.commit()

        # Refresh entities
        db.refresh(new_order)
        for p in modified_products:
            db.refresh(p)

        return new_order

    @staticmethod
    def get_order_by_id(db: Session, order_id: int) -> Order:
        return db.query(Order).filter(Order.id == order_id).first()

    @staticmethod
    def get_order_by_number(db: Session, order_number: str) -> Order:
        return db.query(Order).filter(Order.order_number == order_number).first()

    @staticmethod
    def get_all_orders(db: Session, skip: int = 0, limit: int = 10) -> list[Order]:
        return (
            db.query(Order)
            .order_by(desc(Order.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_orders_by_status(
        db: Session, status: OrderStatus, skip: int = 0, limit: int = 10
    ) -> list[Order]:
        return (
            db.query(Order)
            .filter(Order.status == status)
            .order_by(desc(Order.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_orders_by_customer_email(
        db: Session, email: str, skip: int = 0, limit: int = 10
    ) -> list[Order]:
        return (
            db.query(Order)
            .filter(Order.customer_email == email)
            .order_by(desc(Order.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def search_orders(
        db: Session,
        skip: int = 0,
        limit: int = 10,
        status: OrderStatus | None = None,
        email: str | None = None,
        order_number: str | None = None,
    ) -> list[Order]:
        query = db.query(Order)
        if status is not None:
            query = query.filter(Order.status == status)
        if email:
            query = query.filter(Order.customer_email == email)
        if order_number:
            query = query.filter(Order.order_number == order_number)

        return (
            query.order_by(desc(Order.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def update_order(
        db: Session, order_id: int, order_data: OrderUpdateDTO
    ) -> Order:
        order = db.query(Order).filter(Order.id == order_id).first()
        if not order:
            return None
        if order.status == OrderStatus.DELIVERED:
            raise ValueError("Order delivered — cannot update. Please request an exchange.")

        if order_data.customer_name:
            order.customer_name = order_data.customer_name
        if order_data.customer_email:
            order.customer_email = order_data.customer_email
        if order_data.customer_phone:
            order.customer_phone = order_data.customer_phone
        if order_data.shipping_address:
            order.shipping_address = order_data.shipping_address
        if order_data.status:
            order.status = order_data.status

        order.updated_at = datetime.utcnow()

        db.commit()
        db.refresh(order)
        return order

    @staticmethod
    def delete_order(db: Session, order_id: int) -> bool:
        order = db.query(Order).filter(Order.id == order_id).first()
        if not order:
            return False
        if order.status == OrderStatus.DELIVERED:
            raise ValueError("Order delivered — cannot delete. Please request an exchange.")

        # Restore stock for each item in the order
        for item in order.items:
            product = db.query(Product).filter(Product.name == item.product_name).first()
            if not product:
                continue
            product.stock += int(item.quantity)
            # Recompute reserve_status based on updated quantities
            if product.reserved_quantity == 0:
                product.reserve_status = ReserveStatus.AVAILABLE
            elif product.reserved_quantity >= product.stock:
                product.reserve_status = ReserveStatus.RESERVED
            else:
                product.reserve_status = ReserveStatus.PARTIALLY_RESERVED
            product.updated_at = datetime.utcnow()

        db.delete(order)
        db.commit()
        return True

    @staticmethod
    def delete_order_item(db: Session, order_id: int, item_id: int):
        order = db.query(Order).filter(Order.id == order_id).first()
        if not order:
            return None

        # Prevent deletion if order already delivered
        if order.status == OrderStatus.DELIVERED:
            raise ValueError("Order delivered — cannot delete items. Please apply for an exchange.")

        item = db.query(OrderItem).filter(OrderItem.id == item_id, OrderItem.order_id == order_id).first()
        if not item:
            return None

        # Adjust order total
        try:
            order.total_amount = max(0.0, order.total_amount - float(item.total_price))
        except Exception:
            order.total_amount = 0.0

        db.delete(item)
        order.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(order)
        return order

    @staticmethod
    def update_order_status(
        db: Session, order_id: int, status: OrderStatus
    ) -> Order:
        order = db.query(Order).filter(Order.id == order_id).first()
        if not order:
            return None
        if order.status == OrderStatus.DELIVERED:
            raise ValueError("Order delivered — status cannot be changed. Please request an exchange.")

        order.status = status
        order.updated_at = datetime.utcnow()

        db.commit()
        db.refresh(order)
        return order

    @staticmethod
    def exchange_order(db: Session, order_id: int) -> Order:
        order = db.query(Order).filter(Order.id == order_id).first()
        if not order:
            return None

        if order.status != OrderStatus.DELIVERED:
            raise ValueError("Exchange allowed only for delivered orders")

        order.status = OrderStatus.EXCHANGED
        order.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(order)
        return order

    @staticmethod
    def get_orders_count(db: Session) -> int:
        return db.query(Order).count()

    @staticmethod
    def get_total_revenue(db: Session) -> float:
        result = db.query(func.sum(Order.total_amount)).scalar()
        return result if result else 0.0
