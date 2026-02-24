from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from src.database.database import get_db
from src.database.models import OrderStatus
from src.module.order.order_dto import (
    OrderCreateDTO,
    OrderUpdateDTO,
    OrderResponseDTO,
    OrderListResponseDTO,
)
from src.module.order.order_service import OrderService
from fastapi import status

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.post("/", response_model=OrderResponseDTO)
def create_order(order_data: OrderCreateDTO, db: Session = Depends(get_db)):
    try:
        order = OrderService.create_order(db, order_data)
        return order
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/", response_model=list[OrderListResponseDTO])
def get_all_orders(
    skip: int = Query(0, ge=0),
    limit: int = Query(10, ge=1, le=100),
    status: OrderStatus | None = Query(None),
    email: str | None = Query(None),
    order_number: str | None = Query(None),
    db: Session = Depends(get_db),
):
    orders = OrderService.search_orders(
        db,
        skip=skip,
        limit=limit,
        status=status,
        email=email,
        order_number=order_number,
    )
    return orders



@router.get("/{order_id}", response_model=OrderResponseDTO)
def get_order(order_id: str, db: Session = Depends(get_db)):
    # Accept either numeric id or order number string (e.g. ORD-...)
    order = None
    if order_id.isdigit():
        order = OrderService.get_order_by_id(db, int(order_id))
    if not order:
        order = OrderService.get_order_by_number(db, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


@router.put("/{order_id}", response_model=OrderResponseDTO)
def update_order(
    order_id: str, order_data: OrderUpdateDTO, db: Session = Depends(get_db)
):
    # Resolve identifier to numeric id when possible
    oid = int(order_id) if order_id.isdigit() else None
    if oid is None:
        # try to find order by number
        order_obj = OrderService.get_order_by_number(db, order_id)
        if not order_obj:
            raise HTTPException(status_code=404, detail="Order not found")
        oid = order_obj.id

    try:
        order = OrderService.update_order(db, oid, order_data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


@router.patch("/{order_id}/status/{status}")
def update_order_status(
    order_id: str, status: OrderStatus, db: Session = Depends(get_db)
):
    oid = int(order_id) if order_id.isdigit() else None
    if oid is None:
        order_obj = OrderService.get_order_by_number(db, order_id)
        if not order_obj:
            raise HTTPException(status_code=404, detail="Order not found")
        oid = order_obj.id

    try:
        order = OrderService.update_order_status(db, oid, status)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"message": f"Order status updated to {status}", "order": order}


# @router.post("/{order_id}/exchange")
# def exchange_order(order_id: str, db: Session = Depends(get_db)):
#     oid = int(order_id) if order_id.isdigit() else None
#     if oid is None:
#         order_obj = OrderService.get_order_by_number(db, order_id)
#         if not order_obj:
#             raise HTTPException(status_code=404, detail="Order not found")
#         oid = order_obj.id

#     try:
#         order = OrderService.exchange_order(db, oid)
#     except ValueError as e:
#         raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

#     if not order:
#         raise HTTPException(status_code=404, detail="Order not found")
#     return {"message": "Exchange requested successfully"}


@router.delete("/{order_id}")
def delete_order(order_id: str, db: Session = Depends(get_db)):
    oid = int(order_id) if order_id.isdigit() else None
    if oid is None:
        order_obj = OrderService.get_order_by_number(db, order_id)
        if not order_obj:
            raise HTTPException(status_code=404, detail="Order not found")
        oid = order_obj.id

    try:
        success = OrderService.delete_order(db, oid)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not success:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"message": "Order deleted successfully"}


@router.delete("/{order_id}/items/{item_id}")
def delete_order_item(order_id: str, item_id: int, db: Session = Depends(get_db)):
    # Resolve order identifier (numeric id or order number)
    oid = int(order_id) if order_id.isdigit() else None
    if oid is None:
        order_obj = OrderService.get_order_by_number(db, order_id)
        if not order_obj:
            raise HTTPException(status_code=404, detail="Order not found")
        oid = order_obj.id

    try:
        order = OrderService.delete_order_item(db, oid, item_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    if order is None:
        raise HTTPException(status_code=404, detail="Order or item not found")

    return {"message": "Item deleted from order", "order_id": oid, "order_total": order.total_amount}
