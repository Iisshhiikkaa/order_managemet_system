from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
from datetime import datetime
from src.database.models import OrderStatus


class OrderItemCreateDTO(BaseModel):
    product_name: str
    quantity: int = Field(gt=0)
    unit_price: float = Field(gt=0)

    class Config:
        from_attributes = True


class OrderItemResponseDTO(OrderItemCreateDTO):
    id: int
    total_price: float
    created_at: datetime

    class Config:
        from_attributes = True


class OrderCreateDTO(BaseModel):
    customer_name: str = Field(min_length=1)
    customer_email: EmailStr
    customer_phone: str
    shipping_address: str = Field(min_length=5)
    items: List[OrderItemCreateDTO] = Field(min_items=1)

    class Config:
        from_attributes = True


class OrderUpdateDTO(BaseModel):
    customer_name: Optional[str] = None
    customer_email: Optional[EmailStr] = None
    customer_phone: Optional[str] = None
    shipping_address: Optional[str] = None
    status: Optional[OrderStatus] = None

    class Config:
        from_attributes = True


class OrderResponseDTO(BaseModel):
    id: int
    order_number: str
    customer_name: str
    customer_email: str
    customer_phone: str
    shipping_address: str
    status: OrderStatus
    total_amount: float
    items: List[OrderItemResponseDTO]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class OrderListResponseDTO(BaseModel):
    id: int
    order_number: str
    customer_name: str
    customer_email: str
    status: OrderStatus
    total_amount: float
    created_at: datetime

    class Config:
        from_attributes = True
