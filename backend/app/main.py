from fastapi import FastAPI
from app.db.database import Base, engine
from app.api.routes import auth, item, stock, admin, report, log
from fastapi.middleware.cors import CORSMiddleware

# ✅ 新增（仅增加这几行）
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pathlib import Path

app = FastAPI(title="Inventory System")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 创建表
Base.metadata.create_all(bind=engine)

# 注册路由
app.include_router(auth.router)
app.include_router(item.router)
app.include_router(stock.router)
app.include_router(admin.router)
app.include_router(report.router)
app.include_router(log.router)

# ✅ ✅ ✅ 新增：禁止缓存
NO_CACHE_HEADERS = {
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "Pragma": "no-cache",
    "Expires": "0",
}

# 保留原来的接口（用于调试）
@app.get("/health")
def root():
    return {"msg": "Inventory system running"}


# =================================================
# ✅ 前端 build 静态文件托管
# =================================================
BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_BUILD = BASE_DIR / "frontend_build"

if FRONTEND_BUILD.exists():
    app.mount(
        "/static",
        StaticFiles(directory=FRONTEND_BUILD / "static"),
        name="static"
    )

    # ✅ favicon
    @app.get("/favicon.png")
    def serve_favicon_png():
        return FileResponse(FRONTEND_BUILD / "favicon.png")

    @app.get("/favicon.ico")
    def serve_favicon_ico():
        favicon_ico = FRONTEND_BUILD / "favicon.ico"

        if favicon_ico.exists():
            return FileResponse(favicon_ico)

        return FileResponse(FRONTEND_BUILD / "favicon.png")

    @app.get("/")
    def serve_index():
        return FileResponse(
            FRONTEND_BUILD / "index.html",
            headers=NO_CACHE_HEADERS   # ✅ 关键
        )

    # ✅ React 路由
    @app.get("/{full_path:path}")
    def serve_react_app(full_path: str):
        return FileResponse(
            FRONTEND_BUILD / "index.html",
            headers=NO_CACHE_HEADERS   # ✅ 关键
        )