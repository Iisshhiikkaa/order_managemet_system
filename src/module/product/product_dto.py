from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from src.database.models import ProductStatus, ReserveStatus


class ProductCreateDTO(BaseModel):
    name: str = Field(min_length=1)
    description: Optional[str] = None
    sku: str
    price: float = Field(gt=0)
    stock: int = Field(ge=0)
    reserved_quantity: int = Field(ge=0, default=0)
    category: str = Field(min_length=1)

    class Config:
        from_attributes = True


class ProductUpdateDTO(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    sku: Optional[str] = None
    price: Optional[float] = Field(None, gt=0)
    stock: Optional[int] = Field(None, ge=0)
    reserved_quantity: Optional[int] = Field(None, ge=0)
    reserve_status: Optional[ReserveStatus] = None
    status: Optional[ProductStatus] = None
    category: Optional[str] = None

    class Config:
        from_attributes = True


class ProductResponseDTO(BaseModel):
    id: int
    name: str
    description: Optional[str]
    sku: str
    price: float
    stock: int
    reserved_quantity: int
    reserve_status: ReserveStatus
    status: ProductStatus
    category: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class ProductListResponseDTO(BaseModel):
    id: int
    name: str
    sku: str
    price: float
    stock: int
    reserved_quantity: int
    reserve_status: ReserveStatus
    status: ProductStatus
    category: str
    created_at: datetime

    class Config:
        from_attributes = True
