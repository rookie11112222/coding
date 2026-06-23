
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.db.database import SessionLocal
from app.db import models

SECRET_KEY = "inventory-secret-key"
security = HTTPBearer()



def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])

        user = db.query(models.User).filter_by(username=payload.get("sub")).first()

        if not user:
            raise Exception()

        return user

    except:
        raise HTTPException(status_code=401, detail="认证失败")


def get_user_permissions(user, db: Session):
    result = db.execute(
        text("""
        SELECT p.code
        FROM sys_permission p
        JOIN sys_role_permission rp ON p.id = rp.permission_id
        WHERE rp.role_id = :role_id
        """),
        {"role_id": user.role_id}
    ).fetchall()
    return [r[0] for r in result]


def require_permission(code: str):
    def wrapper(user=Depends(get_current_user), db: Session = Depends(get_db)):
        perms = get_user_permissions(user, db)
        if code not in perms:
            raise HTTPException(status_code=403, detail="无权限")
        return user
    return wrapper
