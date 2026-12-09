"""FastAPI entrypoint for Vinamilk Smart WMS 3D."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

from app_vinamilk.backend.database import SessionLocal, UPLOADS_DIR, get_db, init_db
from app_vinamilk.backend.routers import analytics, audit, container, inbound, outbound, products, storage, warehouse
from app_vinamilk.backend.seed import reset_demo_db, seed_vinamilk_data

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite tables and seed demo data if empty on startup."""
    init_db()
    db = SessionLocal()
    try:
        seed_vinamilk_data(db, force_reset=False)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Vinamilk Smart WMS 3D API",
    version="1.0.0",
    description="Hệ thống Giả lập Quản lý Kho Thông minh AS/RS Vinamilk (Course 416038)",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8001",
        "http://127.0.0.1:8001",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (
    warehouse.router,
    products.router,
    inbound.router,
    storage.router,
    audit.router,
    outbound.router,
    container.router,
    analytics.router,
):
    app.include_router(r)

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok", "app": "Vinamilk Smart WMS 3D"}


@app.post("/api/demo/reset")
def reset_demo(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Reset database to clean Vinamilk demo baseline."""
    res = reset_demo_db(db)
    return {"ok": True, "message": "Đã khôi phục dữ liệu mẫu Vinamilk chuẩn thuyết trình", **res}


if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
