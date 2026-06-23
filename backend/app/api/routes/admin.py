from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.db.database import SessionLocal
from app.api.deps import require_permission
from app.core.logger import record_log
from app.db import models
from app.core.security import hash_password

router = APIRouter(prefix="/admin", tags=["权限管理"])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


ROLE_MAP = {
    "super_admin": 1,
    "admin": 2,
    "user": 3,
}

ROLE_NAME_MAP = {
    1: "super_admin",
    2: "admin",
    3: "user",
}


def ensure_default_admin(db: Session):
    roles = [
        {"id": 1, "name": "super_admin"},
        {"id": 2, "name": "admin"},
        {"id": 3, "name": "user"},
    ]

    for role in roles:
        db.execute(
            text("""
            INSERT OR IGNORE INTO sys_role (id, name)
            VALUES (:id, :name)
            """),
            role
        )

    admin_user = db.query(models.User).filter(
        models.User.username == "admin"
    ).first()

    if not admin_user:
        admin_user = models.User(
            username="admin",
            name="admin",
            password_hash=hash_password("Admin@123"),
            role_id=1
        )
        db.add(admin_user)

    db.commit()


# =========================
# 账号权限页面：查询账号
# =========================
@router.get("/users")
def list_users_for_account_permission(db: Session = Depends(get_db)):
    ensure_default_admin(db)

    users = db.query(models.User).order_by(models.User.id.asc()).all()

    result = []

    for u in users:
        result.append({
            "id": u.id,
            "key": u.id,
            "username": u.username,
            "name": u.name or u.username,
            "role": ROLE_NAME_MAP.get(u.role_id, "user")
        })

    return result


# =========================
# 账号权限页面：创建账号
# =========================
@router.post("/users")
def create_user_for_account_permission(data: dict, db: Session = Depends(get_db)):
    try:
        ensure_default_admin(db)

        username = data.get("username")
        name = data.get("name")
        role = data.get("role")
        password = data.get("password")

        if not username or not name or not role or not password:
            raise HTTPException(status_code=400, detail="参数不完整")

        exists = db.query(models.User).filter(
            models.User.username == username
        ).first()

        if exists:
            raise HTTPException(status_code=400, detail="账号已存在")

        role_id = ROLE_MAP.get(role)

        if not role_id:
            raise HTTPException(status_code=400, detail="角色无效")

        new_user = models.User(
            username=username,
            name=name,
            password_hash=hash_password(password),
            role_id=role_id
        )

        db.add(new_user)

        record_log(
            db,
            username="admin",
            module="账号权限",
            action="创建账号",
            detail=f"账号:{username}, 姓名:{name}, 角色:{role}"
        )

        db.commit()

        return {"msg": "账号创建成功"}

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


# =========================
# 账号权限页面：修改密码
# =========================
@router.put("/users/{user_id}/password")
def update_user_password_for_account_permission(
    user_id: int,
    data: dict,
    db: Session = Depends(get_db)
):
    try:
        password = data.get("password")

        if not password:
            raise HTTPException(status_code=400, detail="密码不能为空")

        user = db.query(models.User).filter(
            models.User.id == user_id
        ).first()

        if not user:
            raise HTTPException(status_code=404, detail="账号不存在")

        user.password_hash = hash_password(password)

        record_log(
            db,
            username="admin",
            module="账号权限",
            action="修改密码",
            detail=f"账号:{user.username}"
        )

        db.commit()

        return {"msg": "密码修改成功"}

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


# =========================
# 原有用户管理
# =========================
@router.post("/user")
def create_user(data: dict,
                user=Depends(require_permission("user:manage")),
                db: Session = Depends(get_db)):

    try:
        db.execute(
            text("""
            INSERT INTO sys_user (username, name, password_hash, role_id)
            VALUES (:username, :name, :password, :role_id)
            """),
            {
                "username": data["username"],
                "name": data.get("name", data["username"]),
                "password": data["password"],
                "role_id": data["role_id"]
            }
        )

        record_log(
            db,
            username=user.username,
            module="用户管理",
            action="创建用户",
            detail=data["username"]
        )

        db.commit()
        return {"msg": "用户创建成功"}

    except Exception as e:
        db.rollback()
        raise HTTPException(500, str(e))


@router.get("/user")
def list_user(user=Depends(require_permission("user:manage")),
              db: Session = Depends(get_db)):

    result = db.execute(text("""
    SELECT u.id, u.username, u.name, u.role_id, r.name
    FROM sys_user u
    LEFT JOIN sys_role r ON u.role_id = r.id
    """)).fetchall()

    return [
        {
            "id": r[0],
            "username": r[1],
            "name": r[2],
            "role_id": r[3],
            "role_name": r[4]
        }
        for r in result
    ]


@router.delete("/user/{user_id}")
def delete_user(user_id: int,
                user=Depends(require_permission("user:manage")),
                db: Session = Depends(get_db)):

    db.execute(
        text("DELETE FROM sys_user WHERE id = :id"),
        {"id": user_id}
    )

    record_log(
        db,
        username=user.username,
        module="用户管理",
        action="删除用户",
        detail=f"用户ID:{user_id}"
    )

    db.commit()
    return {"msg": "删除成功"}


# =========================
# 角色管理
# =========================
@router.post("/role")
def create_role(data: dict,
                user=Depends(require_permission("role:manage")),
                db: Session = Depends(get_db)):

    db.execute(
        text("""
        INSERT INTO sys_role (name)
        VALUES (:name)
        """),
        {"name": data["name"]}
    )

    record_log(
        db,
        username=user.username,
        module="角色管理",
        action="创建角色",
        detail=data["name"]
    )

    db.commit()
    return {"msg": "角色创建成功"}


@router.get("/role")
def list_role(user=Depends(require_permission("role:manage")),
              db: Session = Depends(get_db)):

    result = db.execute(text("""
    SELECT id, name FROM sys_role
    """)).fetchall()

    return [
        {"id": r[0], "name": r[1]}
        for r in result
    ]


@router.delete("/role/{role_id}")
def delete_role(role_id: int,
                user=Depends(require_permission("role:manage")),
                db: Session = Depends(get_db)):

    db.execute(
        text("DELETE FROM sys_role WHERE id = :id"),
        {"id": role_id}
    )

    record_log(
        db,
        username=user.username,
        module="角色管理",
        action="删除角色",
        detail=f"角色ID:{role_id}"
    )

    db.commit()
    return {"msg": "删除成功"}


@router.get("/permission")
def list_permission(user=Depends(require_permission("role:manage")),
                    db: Session = Depends(get_db)):

    result = db.execute(text("""
    SELECT id, code, name FROM sys_permission
    """)).fetchall()

    return [
        {"id": r[0], "code": r[1], "name": r[2]}
        for r in result
    ]


@router.post("/role/permission")
def bind_permission(data: dict,
                    user=Depends(require_permission("role:manage")),
                    db: Session = Depends(get_db)):

    db.execute(
        text("DELETE FROM sys_role_permission WHERE role_id = :role_id"),
        {"role_id": data["role_id"]}
    )

    for pid in data["permission_ids"]:
        db.execute(
            text("""
            INSERT INTO sys_role_permission (role_id, permission_id)
            VALUES (:role_id, :pid)
            """),
            {
                "role_id": data["role_id"],
                "pid": pid
            }
        )

    record_log(
        db,
        username=user.username,
        module="角色管理",
        action="分配权限",
        detail=f"角色ID:{data['role_id']} 权限:{data['permission_ids']}"
    )

    db.commit()

    return {"msg": "权限绑定成功"}