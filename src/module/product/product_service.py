from sqlalchemy.orm import Session
from sqlalchemy import desc, func
from src.database.models import Product, ProductStatus, ReserveStatus
from src.module.product.product_dto import (
    ProductCreateDTO,
    ProductUpdateDTO,
    ProductResponseDTO,
    ProductListResponseDTO,
)
from datetime import datetime


class ProductService:
    @staticmethod
    def create_product(db: Session, product_data: ProductCreateDTO) -> Product:
        new_product = Product(
            name=product_data.name,
            description=product_data.description,
            sku=product_data.sku,
            price=product_data.price,
            stock=product_data.stock,
            category=product_data.category,
        )

        db.add(new_product)
        db.commit()
        db.refresh(new_product)
        return new_product

    @staticmethod
    def get_product_by_id(db: Session, product_id: int) -> Product:
        return db.query(Product).filter(Product.id == product_id).first()

    @staticmethod
    def get_product_by_sku(db: Session, sku: str) -> Product:
        return db.query(Product).filter(Product.sku == sku).first()

    @staticmethod
    def get_product_by_name(db: Session, name: str) -> Product:
        return db.query(Product).filter(Product.name == name).first()

    @staticmethod
    def search_products_by_name(
        db: Session, search_term: str, skip: int = 0, limit: int = 10
    ) -> list[Product]:
        return (
            db.query(Product)
            .filter(Product.name.ilike(f"%{search_term}%"))
            .order_by(desc(Product.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_all_products(db: Session, skip: int = 0, limit: int = 10) -> list[Product]:
        return (
            db.query(Product)
            .order_by(desc(Product.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_products_by_category(
        db: Session, category: str, skip: int = 0, limit: int = 10
    ) -> list[Product]:
        return (
            db.query(Product)
            .filter(Product.category == category)
            .order_by(desc(Product.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_products_by_status(
        db: Session, status: ProductStatus, skip: int = 0, limit: int = 10
    ) -> list[Product]:
        return (
            db.query(Product)
            .filter(Product.status == status)
            .order_by(desc(Product.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_low_stock_products(db: Session, threshold: int = 10) -> list[Product]:
        return (
            db.query(Product)
            .filter(Product.stock <= threshold)
            .filter(Product.status == ProductStatus.ACTIVE)
            .order_by(Product.stock)
            .all()
        )

    @staticmethod
    def search_products(
        db: Session, search_term: str, skip: int = 0, limit: int = 10
    ) -> list[Product]:
        return (
            db.query(Product)
            .filter(
                (Product.name.ilike(f"%{search_term}%"))
                | (Product.description.ilike(f"%{search_term}%"))
                | (Product.sku.ilike(f"%{search_term}%"))
            )
            .order_by(desc(Product.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def search_products_combined(
        db: Session,
        skip: int = 0,
        limit: int = 10,
        status: ProductStatus | None = None,
        category: str | None = None,
        search_term: str | None = None,
        low_stock_threshold: int | None = None,
    ) -> list[Product]:
        query = db.query(Product)

        if status is not None:
            query = query.filter(Product.status == status)
        if category:
            query = query.filter(Product.category == category)
        if search_term:
            query = query.filter(
                (Product.name.ilike(f"%{search_term}%"))
                | (Product.description.ilike(f"%{search_term}%"))
                | (Product.sku.ilike(f"%{search_term}%"))
            )
        if low_stock_threshold is not None:
            query = query.filter(Product.stock <= low_stock_threshold)
            if status is None:
                query = query.filter(Product.status == ProductStatus.ACTIVE)

        return (
            query.order_by(desc(Product.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def update_product(
        db: Session, product_id: int, product_data: ProductUpdateDTO
    ) -> Product:
        product = db.query(Product).filter(Product.id == product_id).first()
        if not product:
            return None

        if product_data.name:
            product.name = product_data.name
        if product_data.description:
            product.description = product_data.description
        if product_data.sku:
            product.sku = product_data.sku
        if product_data.price:
            product.price = product_data.price
        if product_data.stock is not None:
            product.stock = product_data.stock
        if product_data.status:
            product.status = product_data.status
        if product_data.category:
            product.category = product_data.category

        product.updated_at = datetime.utcnow()

        db.commit()
        db.refresh(product)
        return product

    @staticmethod
    def update_stock(db: Session, product_id: int, quantity: int) -> Product:
        product = db.query(Product).filter(Product.id == product_id).first()
        if not product:
            return None

        product.stock += quantity
        product.updated_at = datetime.utcnow()

        db.commit()
        db.refresh(product)
        return product

    @staticmethod
    def delete_product(db: Session, product_id: int) -> bool:
        product = db.query(Product).filter(Product.id == product_id).first()
        if not product:
            return False

        db.delete(product)
        db.commit()
        return True

    @staticmethod
    def reserve_product(db: Session, product_id: int, quantity: int):
        product = db.query(Product).filter(Product.id == product_id).first()
        if not product:
            return None

        # Ensure enough stock is available to reserve
        available = product.stock - product.reserved_quantity
        if quantity <= 0 or available < quantity:
            return None

        product.reserved_quantity += quantity
        # Adjust reserve_status
        if product.reserved_quantity >= product.stock:
            product.reserve_status = ReserveStatus.RESERVED
        else:
            product.reserve_status = ReserveStatus.PARTIALLY_RESERVED

        product.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(product)
        return product

    @staticmethod
    def unreserve_product(db: Session, product_id: int, quantity: int):
        product = db.query(Product).filter(Product.id == product_id).first()
        if not product:
            return None

        # Reduce reserved quantity (do not go below 0)
        product.reserved_quantity = max(0, product.reserved_quantity - quantity)
        if product.reserved_quantity == 0:
            product.reserve_status = ReserveStatus.AVAILABLE
        elif product.reserved_quantity < product.stock:
            product.reserve_status = ReserveStatus.PARTIALLY_RESERVED
        else:
            product.reserve_status = ReserveStatus.RESERVED

        product.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(product)
        return product

    @staticmethod
    def get_products_count(db: Session) -> int:
        return db.query(Product).count()

    @staticmethod
    def get_total_inventory_value(db: Session) -> float:
        result = db.query(func.sum(Product.price * Product.stock)).scalar()
        return result if result else 0.0

    @staticmethod
    def get_all_categories(db: Session) -> list[str]:
        categories = db.query(Product.category).distinct().all()
        return [cat[0] for cat in categories if cat[0]]
