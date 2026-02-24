from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from src.database.database import Base, engine
from src.database.models import Order, OrderItem, Product
from src.module.order.order_controller import router as order_router
from src.module.product.product_controller import router as product_router

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Order Management System",
    description="A comprehensive order management system API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(order_router)
app.include_router(product_router)

FRONTEND_DIR = Path(__file__).parent / "frontend"
REACT_DIST_DIR = FRONTEND_DIR / "react-app" / "dist"

if FRONTEND_DIR.exists():
    app.mount("/frontend", StaticFiles(directory=FRONTEND_DIR), name="frontend")

if REACT_DIST_DIR.exists():
    app.mount("/app", StaticFiles(directory=REACT_DIST_DIR, html=True), name="react-frontend")
else:

    @app.get("/app")
    def serve_frontend():
        index_path = FRONTEND_DIR / "index.html"
        if not index_path.exists():
            raise HTTPException(status_code=404, detail="Frontend not found")
        return FileResponse(index_path)


@app.get("/")
def read_root():
    return {
        "message": "Welcome to Order Management System API",
        "version": "1.0.0",
        "docs": "/docs",
        "frontend": "/app",
        "openapi_schema": "/openapi.json",
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)
