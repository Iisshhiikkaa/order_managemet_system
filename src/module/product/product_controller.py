from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, status
from sqlalchemy.orm import Session
from src.database.database import get_db
from src.database.models import ProductStatus
from src.database.models import ReserveStatus
from src.module.product.product_dto import (
    ProductCreateDTO,
    ProductUpdateDTO,
    ProductResponseDTO,
    ProductListResponseDTO,
)
from src.module.product.product_service import ProductService
from src.module.product.product_dto import ProductCreateDTO
import io
import os
import uuid
from pathlib import Path

try:
    from openpyxl import load_workbook
except Exception:
    load_workbook = None

BASE_DIR = Path(__file__).resolve().parents[4]
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

router = APIRouter(prefix="/api/products", tags=["products"])


@router.post("/", response_model=ProductResponseDTO)
def create_product(product_data: ProductCreateDTO, db: Session = Depends(get_db)):
    existing = ProductService.get_product_by_sku(db, product_data.sku)
    if existing:
        raise HTTPException(status_code=400, detail="Product with this SKU already exists")
    
    product = ProductService.create_product(db, product_data)
    return product


@router.get("/", response_model=list[ProductListResponseDTO])
def get_all_products(
    skip: int = Query(0, ge=0),
    limit: int = Query(10, ge=1, le=100),
    status: ProductStatus | None = Query(None),
    category: str | None = Query(None),
    q: str | None = Query(None, min_length=1),
    low_stock_threshold: int | None = Query(None, ge=0),
    db: Session = Depends(get_db),
):
    products = ProductService.search_products_combined(
        db,
        skip=skip,
        limit=limit,
        status=status,
        category=category,
        search_term=q,
        low_stock_threshold=low_stock_threshold,
    )
    return products


@router.get("/stats")
def get_product_stats(db: Session = Depends(get_db)):
    count = ProductService.get_products_count(db)
    value = ProductService.get_total_inventory_value(db)
    categories = ProductService.get_all_categories(db)
    return {
        "total_products": count,
        "inventory_value": value,
        "categories": categories,
    }


@router.get("/{product_id}", response_model=ProductResponseDTO | list[ProductListResponseDTO])
def get_product(product_id: str, db: Session = Depends(get_db)):
    if product_id.isdigit():
        product = ProductService.get_product_by_id(db, int(product_id))
        if not product:
            raise HTTPException(status_code=404, detail="Product not found")
        return product

    term = product_id.strip()
    if len(term) < 3:
        raise HTTPException(status_code=400, detail="Search term must be at least 3 characters")

    products = ProductService.search_products_by_name(db, term, skip=0, limit=50)
    return products



@router.put("/{product_id}", response_model=ProductResponseDTO)
def update_product(
    product_id: int,
    product_data: ProductUpdateDTO,
    db: Session = Depends(get_db),
):
    product = ProductService.update_product(db, product_id, product_data)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


# @router.patch("/{product_id}/stock")
# def update_product_stock(
#     product_id: int,
#     quantity: int = Query(...),
#     db: Session = Depends(get_db),
# ):
#     product = ProductService.update_stock(db, product_id, quantity)
#     if not product:
#         raise HTTPException(status_code=404, detail="Product not found")
    
#     return {
#         "message": "Stock updated successfully",
#         "product_id": product_id,
#         "new_stock": product.stock,
#     }


@router.post("/{product_id}/reservation")
def update_reservation(
    product_id: int,
    action: str = Query(..., pattern="^(reserve|unreserve)$"),
    quantity: int = Query(..., ge=1),
    db: Session = Depends(get_db),
):
    if action == "reserve":
        product = ProductService.reserve_product(db, product_id, quantity)
        if not product:
            raise HTTPException(status_code=400, detail="Unable to reserve product (insufficient stock or not found)")
        message = "Product reserved"
    else:
        product = ProductService.unreserve_product(db, product_id, quantity)
        if not product:
            raise HTTPException(status_code=400, detail="Unable to unreserve product (not found)")
        message = "Product unreserved"

    return {
        "message": message,
        "product_id": product_id,
        "reserved_quantity": product.reserved_quantity,
        "reserve_status": product.reserve_status,
    }


@router.delete("/{product_id}")
def delete_product(product_id: int, db: Session = Depends(get_db)):
    success = ProductService.delete_product(db, product_id)
    if not success:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"message": "Product deleted successfully"}


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_products(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Upload an Excel file (.xlsx) with product rows to create products in bulk.

    Expected header names: name, description, sku, price, stock, reserved_quantity (optional), category
    """
    if load_workbook is None:
        raise HTTPException(status_code=500, detail="Excel support not available on server")

    if not (file.filename.endswith(".xlsx") or file.filename.endswith(".xls")):
        raise HTTPException(status_code=400, detail="Please upload an Excel file (.xlsx/.xls)")

    content = await file.read()

    # Save uploaded file for later listing/viewing
    unique_name = f"{uuid.uuid4().hex}_{Path(file.filename).name}"
    saved_path = UPLOAD_DIR / unique_name
    try:
        with open(saved_path, "wb") as fh:
            fh.write(content)
    except Exception:
        # non-fatal: continue but note we couldn't save
        saved_path = None
    try:
        wb = load_workbook(filename=io.BytesIO(content), data_only=True)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse Excel file: {e}")

    sheet = wb.active
    rows = list(sheet.iter_rows(values_only=True))
    if not rows or len(rows) < 2:
        raise HTTPException(status_code=400, detail="Excel file must contain a header row and at least one data row")

    headers = [str(h).strip() if h is not None else "" for h in rows[0]]
    required = {"name", "sku", "price", "stock", "category"}
    if not required.issubset({h.lower() for h in headers}):
        raise HTTPException(status_code=400, detail=f"Missing required columns: {', '.join(required)}")

    created = []
    skipped = []
    errors = []

    for ridx, row in enumerate(rows[1:], start=2):
        try:
            data = {headers[i].lower(): row[i] for i in range(len(headers))}
            # Normalize and cast
            payload = {
                "name": str(data.get("name") or "").strip(),
                "description": data.get("description"),
                "sku": str(data.get("sku") or "").strip(),
                "price": float(data.get("price")) if data.get("price") is not None else None,
                "stock": int(data.get("stock")) if data.get("stock") is not None else 0,
                "reserved_quantity": int(data.get("reserved_quantity")) if data.get("reserved_quantity") is not None else 0,
                "category": str(data.get("category") or "").strip(),
            }

            # Check SKU uniqueness
            existing = ProductService.get_product_by_sku(db, payload["sku"])
            if existing:
                skipped.append({"row": ridx, "sku": payload["sku"], "reason": "SKU exists"})
                continue

            # Validate via DTO
            dto = ProductCreateDTO(**payload)
            prod = ProductService.create_product(db, dto)
            created.append({"row": ridx, "id": prod.id, "sku": prod.sku})
        except Exception as e:
            errors.append({"row": ridx, "error": str(e)})

    resp = {
        "success": True,
        "total_rows": len(rows) - 1,
        "created_count": len(created),
        "created": created,
        "skipped_count": len(skipped),
        "skipped": skipped,
        "errors_count": len(errors),
        "errors": errors,
    }
    if saved_path:
        resp["uploaded_file"] = {"filename": saved_path.name, "path": str(saved_path), "rows": len(rows) - 1}
    return resp


@router.get("/uploads")
def uploads(
    filename: str | None = Query(None),
    mode: str = Query("preview", pattern="^(preview|download)$"),
):
    """List uploaded files or preview/download a specific file when filename is provided."""
    if not filename:
        files = []
        for f in UPLOAD_DIR.iterdir():
            if f.is_file() and f.suffix.lower() in (".xls", ".xlsx"):
                stat = f.stat()
                files.append({
                    "filename": f.name,
                    "size": stat.st_size,
                    "modified": stat.st_mtime,
                })
        return {"files": sorted(files, key=lambda x: x["modified"], reverse=True)}

    safe_name = Path(filename).name
    path = UPLOAD_DIR / safe_name
    if not path.exists() or not path.is_file():
        raise HTTPException(status_code=404, detail="Uploaded file not found")

    if mode == "download":
        return FileResponse(path, filename=safe_name)

    if load_workbook is None:
        raise HTTPException(status_code=500, detail="Excel support not available on server")

    try:
        wb = load_workbook(filename=path, data_only=True)
        sheet = wb.active
        rows = list(sheet.iter_rows(values_only=True))
        headers = [str(h).strip() if h is not None else "" for h in rows[0]] if rows else []
        data_rows = []
        for row in rows[1:101]:
            data_rows.append({headers[i].lower(): row[i] for i in range(len(headers))})
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse Excel file: {e}")

    return {"filename": safe_name, "rows_count": max(0, len(rows)-1), "preview": data_rows}
