"""1-command offline launcher for Vinamilk Smart WMS 3D."""

from __future__ import annotations

import threading
import webbrowser
from pathlib import Path

import uvicorn

ROOT_DIR = Path(__file__).resolve().parent
FRONTEND_DIST = ROOT_DIR / "app_vinamilk" / "frontend" / "dist" / "index.html"
URL = "http://127.0.0.1:8001"


def main() -> None:
    """Start FastAPI + SPA server on port 8001 and open browser automatically."""
    if not FRONTEND_DIST.exists():
        print(
            "[CẢNH BÁO] Chưa tìm thấy bản build Frontend tại app_vinamilk/frontend/dist/index.html.\n"
            "Hãy chạy: cd app_vinamilk/frontend && npm run build"
        )
    else:
        print(f"Đang khởi chạy Vinamilk Smart WMS 3D tại {URL} ...")
        threading.Timer(1.5, lambda: webbrowser.open(URL)).start()

    uvicorn.run(
        "app_vinamilk.backend.main:app",
        host="127.0.0.1",
        port=8001,
        log_level="info",
    )


if __name__ == "__main__":
    main()
