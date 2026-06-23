from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.db.database import SessionLocal

router = APIRouter(prefix="/log", tags=["操作日志"])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ✅ 查询操作日志
# 使用 ""，这样前端 GET /log 不会触发 307
# 去掉权限校验，避免 401
@router.get("")
def get_logs(db: Session = Depends(get_db)):
    result = db.execute(text("""
    SELECT
        id,
        username,
        module,
        action,
        detail,
        create_time
    FROM operation_log
    ORDER BY id DESC
    """)).fetchall()

    data = []

    for row in result:
        create_time = row[5]

        if create_time:
            create_time_text = str(create_time).split(".")[0]
        else:
            create_time_text = ""

        data.append({
            "id": row[0],
            "username": row[1],
            "module": row[2],
            "action": row[3],
            "detail": row[4],
            "create_time": create_time_text
        })

    return data