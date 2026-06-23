from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.db.database import SessionLocal
from app.db import models
from app.core.logger import record_log

router = APIRouter(prefix="/items")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ✅ 查询商品
@router.get("")
def list_items(db: Session = Depends(get_db)):
    return db.query(models.Item).all()


# ✅ 新增商品
@router.post("")
def create_item(item: dict, db: Session = Depends(get_db)):
    try:
        db_item = models.Item(**item)
        db.add(db_item)

        record_log(
            db,
            username="admin",
            module="商品管理",
            action="新增商品",
            detail=f"系统:{item.get('system_name', '')}, 名称:{item.get('item_name', '')}, 资产与否:{item.get('is_asset', '')}"
        )

        db.commit()
        db.refresh(db_item)
        return db_item

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


# ✅ 修改商品
# 注意：
# 1. 这里不修改 is_asset，满足“资产与否不能修改”的要求
# 2. 支持 safety_stock，用于安全库存数量
@router.put("/{item_id}")
def update_item(item_id: int, data: dict, db: Session = Depends(get_db)):
    try:
        old_item = db.query(models.Item).filter(models.Item.id == item_id).first()

        db.execute(
            text("""
            UPDATE item_master
            SET system_name = :system_name,
                item_name = :item_name,
                item_usage = :item_usage,
                unit = :unit,
                safety_stock = COALESCE(:safety_stock, safety_stock)
            WHERE id = :id
            """),
            {
                "system_name": data.get("system_name"),
                "item_name": data.get("item_name"),
                "item_usage": data.get("item_usage"),
                "unit": data.get("unit"),
                "safety_stock": data.get("safety_stock"),
                "id": item_id
            }
        )

        record_log(
            db,
            username="admin",
            module="商品管理",
            action="修改商品",
            detail=f"商品ID:{item_id}, 原名称:{old_item.item_name if old_item else ''}, 新名称:{data.get('item_name', '')}"
        )

        db.commit()
        return {"msg": "修改成功"}

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


# ✅ 删除商品
@router.delete("/{item_id}")
def delete_item(item_id: int, db: Session = Depends(get_db)):
    try:
        old_item = db.query(models.Item).filter(models.Item.id == item_id).first()

        db.execute(
            text("DELETE FROM item_master WHERE id = :id"),
            {"id": item_id}
        )

        record_log(
            db,
            username="admin",
            module="商品管理",
            action="删除商品",
            detail=f"商品ID:{item_id}, 名称:{old_item.item_name if old_item else ''}"
        )

        db.commit()
        return {"msg": "删除成功"}

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))