from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.db.database import SessionLocal
from app.core.security import create_token, verify_password

router = APIRouter(prefix="/auth")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@router.post("/login")
def login(data: dict, db: Session = Depends(get_db)):
    result = db.execute(
        text("""
        SELECT id, username, password_hash, role_id
        FROM sys_user
        WHERE username = :username
        """),
        {"username": data["username"]}
    ).fetchone()

    if not result:
        raise HTTPException(status_code=401, detail="用户不存在")

    user_id = result[0]
    username = result[1]
    password_hash = result[2]
    role_id = result[3]

    # ✅ 加密密码验证
    if not verify_password(data["password"], password_hash):
        raise HTTPException(status_code=401, detail="密码错误")

    token = create_token({
        "user_id": user_id,
        "username": username,
        "role_id": role_id
    })

    # ✅ 保持返回 token，避免前端大改
    return {
        "token": token,
        "username": username
    }
