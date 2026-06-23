from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.db.database import SessionLocal
from app.db import models
from app.core.logger import record_log
from datetime import datetime, timedelta
import uuid
import base64
from io import BytesIO
from openpyxl import Workbook

router = APIRouter(prefix="/stock")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_beijing_time():
    return (datetime.utcnow() + timedelta(hours=8)).replace(microsecond=0)


def get_current_stock(db: Session, item_id: int):
    result = db.execute(
        text("""
        SELECT IFNULL(SUM(
            CASE
                WHEN transaction_type = 'IN' THEN quantity
                WHEN transaction_type = 'OUT' THEN -quantity
                ELSE 0
            END
        ), 0)
        FROM stock_transaction
        WHERE item_id = :item_id
        """),
        {"item_id": item_id}
    ).fetchone()

    return result[0] if result else 0


def build_failed_excel_base64(failed_items):
    if not failed_items:
        return ""

    wb = Workbook()
    ws = wb.active
    ws.title = "上传失败数据"

    headers = ["行号", "系统", "物品", "序列号", "数量", "失败原因"]
    ws.append(headers)

    for item in failed_items:
        ws.append([
            item.get("row_no", ""),
            item.get("system_name", ""),
            item.get("item_name", ""),
            item.get("serial_no", ""),
            item.get("quantity", ""),
            item.get("error_msg", "")
        ])

    file_stream = BytesIO()
    wb.save(file_stream)
    file_stream.seek(0)

    return base64.b64encode(file_stream.read()).decode("utf-8")


@router.post("/in")
def stock_in(data: dict, db: Session = Depends(get_db)):
    try:
        item = db.query(models.Item).filter(models.Item.id == data["item_id"]).first()

        if not item:
            raise HTTPException(status_code=404, detail="商品不存在")

        serial_no = data.get("serial_no", "")
        serial_no = serial_no.strip() if serial_no else "N/A"

        it_asset_no = data.get("it_asset_no", "")
        it_asset_no = it_asset_no.strip() if it_asset_no else ""

        if item.is_asset == "Y" and serial_no == "N/A":
            raise HTTPException(status_code=400, detail="资产商品必须输入序列号")

        if serial_no != "N/A":
            exists = db.execute(
                text("""
                SELECT id
                FROM stock_transaction
                WHERE serial_no = :serial_no
                LIMIT 1
                """),
                {"serial_no": serial_no}
            ).fetchone()

            if exists:
                raise HTTPException(status_code=400, detail="序列号重复，请重新输入")

        trx = models.StockTransaction(
            transaction_no=str(uuid.uuid4()),
            transaction_type="IN",
            item_id=data["item_id"],
            quantity=data["quantity"],
            serial_no=serial_no,
            it_asset_no=it_asset_no,
            out_location="",
            operator_name=data.get("operator_name", ""),
            create_time=get_beijing_time()
        )

        db.add(trx)

        if item.is_asset == "Y":
            exists_asset = db.execute(
                text("""
                SELECT id
                FROM asset_inventory
                WHERE serial_no = :serial_no
                LIMIT 1
                """),
                {"serial_no": serial_no}
            ).fetchone()

            if not exists_asset:
                db.execute(
                    text("""
                    INSERT INTO asset_inventory (
                        category,
                        it_asset_no,
                        system_name,
                        item_name,
                        serial_no,
                        asset_label,
                        discard_reason,
                        create_time
                    )
                    VALUES (
                        :category,
                        :it_asset_no,
                        :system_name,
                        :item_name,
                        :serial_no,
                        :asset_label,
                        :discard_reason,
                        :create_time
                    )
                    """),
                    {
                        "category": "库存",
                        "it_asset_no": it_asset_no,
                        "system_name": item.system_name,
                        "item_name": item.item_name,
                        "serial_no": serial_no,
                        "asset_label": "N",
                        "discard_reason": "",
                        "create_time": get_beijing_time()
                    }
                )

        record_log(
            db,
            username="admin",
            module="入库出库",
            action="入库",
            detail=f"系统:{item.system_name}, 物品:{item.item_name}, 序列号:{serial_no}, 数量:{data['quantity']}"
        )

        db.commit()

        return {"msg": "入库成功"}

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/out")
def stock_out(data: dict, db: Session = Depends(get_db)):
    try:
        item = db.query(models.Item).filter(models.Item.id == data["item_id"]).first()

        if not item:
            raise HTTPException(status_code=404, detail="商品不存在")

        current_stock = get_current_stock(db, data["item_id"])

        if data["quantity"] > current_stock:
            raise HTTPException(status_code=400, detail="出库数量不能大于当前库存")

        serial_no = data.get("serial_no", "")
        serial_no = serial_no.strip() if serial_no else "N/A"

        out_location = data.get("out_location", "")
        out_location = out_location.strip() if out_location else ""

        if not out_location:
            raise HTTPException(status_code=400, detail="出库位置不能为空")

        asset_row = db.execute(
            text("""
            SELECT it_asset_no
            FROM asset_inventory
            WHERE serial_no = :serial_no
            LIMIT 1
            """),
            {"serial_no": serial_no}
        ).fetchone()

        it_asset_no = asset_row[0] if asset_row else ""

        trx = models.StockTransaction(
            transaction_no=str(uuid.uuid4()),
            transaction_type="OUT",
            item_id=data["item_id"],
            quantity=data["quantity"],
            serial_no=serial_no,
            it_asset_no=it_asset_no,
            out_location=out_location,
            operator_name=data.get("operator_name", ""),
            create_time=get_beijing_time()
        )

        db.add(trx)

        if serial_no != "N/A":
            db.execute(
                text("""
                UPDATE asset_inventory
                SET category = :category
                WHERE serial_no = :serial_no
                """),
                {
                    "category": "使用中",
                    "serial_no": serial_no
                }
            )

        record_log(
            db,
            username="admin",
            module="入库出库",
            action="出库",
            detail=f"系统:{item.system_name}, 物品:{item.item_name}, 序列号:{serial_no}, 数量:{data['quantity']}, 出库位置:{out_location}"
        )

        db.commit()

        return {"msg": "出库成功"}

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/transactions")
def list_stock_transactions(db: Session = Depends(get_db)):
    rows = db.execute(text("""
    SELECT
        t.id,
        t.transaction_type,
        t.item_id,
        i.system_name,
        i.item_name,
        i.safety_stock,
        t.it_asset_no,
        t.serial_no,
        t.quantity,
        t.create_time,
        t.out_location
    FROM stock_transaction t
    LEFT JOIN item_master i ON t.item_id = i.id
    ORDER BY t.create_time ASC, t.id ASC
    """)).fetchall()

    stock_map = {}
    result = []

    for row in rows:
        item_id = row[2]

        if item_id not in stock_map:
            stock_map[item_id] = 0

        if row[1] == "IN":
            stock_map[item_id] += row[8]
            category = "入库"
        else:
            stock_map[item_id] -= row[8]
            category = "出库"

        current_stock = stock_map[item_id]
        safety_stock = row[5] or 0
        need_buy = safety_stock - current_stock if current_stock < safety_stock else 0

        if row[9]:
            time_text = str(row[9]).split(".")[0]
        else:
            time_text = ""

        result.append({
            "key": row[0],
            "category": category,
            "item_id": item_id,
            "system_name": row[3] or "未分类",
            "item_name": row[4],
            "it_asset_no": row[6] or "",
            "serial_no": row[7] or "N/A",
            "quantity": row[8],
            "stock": current_stock,
            "safety_stock": safety_stock,
            "need_buy": need_buy,
            "out_location": row[10] or "",
            "time": time_text
        })

    return list(reversed(result))


@router.get("/asset-inventory")
def list_asset_inventory(db: Session = Depends(get_db)):
    rows = db.execute(text("""
    SELECT
        id,
        category,
        it_asset_no,
        system_name,
        item_name,
        serial_no,
        asset_label,
        discard_reason,
        create_time
    FROM asset_inventory
    ORDER BY id DESC
    """)).fetchall()

    result = []

    for row in rows:
        result.append({
            "id": row[0],
            "key": row[0],
            "category": row[1] or "库存",
            "it_asset_no": row[2] or "",
            "system_name": row[3] or "",
            "item_name": row[4] or "",
            "serial_no": row[5] or "",
            "asset_label": row[6] or "N",
            "discard_reason": row[7] or "",
            "create_time": str(row[8]).split(".")[0] if row[8] else ""
        })

    return result


@router.put("/asset-inventory/{asset_id}")
def update_asset_inventory(asset_id: int, data: dict, db: Session = Depends(get_db)):
    try:
        asset = db.execute(
            text("""
            SELECT id, serial_no
            FROM asset_inventory
            WHERE id = :id
            """),
            {"id": asset_id}
        ).fetchone()

        if not asset:
            raise HTTPException(status_code=404, detail="资产不存在")

        it_asset_no = data.get("it_asset_no", "")
        it_asset_no = it_asset_no.strip() if it_asset_no else ""

        asset_label = data.get("asset_label", "N")
        asset_label = asset_label.strip() if asset_label else "N"

        if asset_label not in ["Y", "N"]:
            raise HTTPException(status_code=400, detail="资产标签只能选择Y或N")

        if it_asset_no:
            exists = db.execute(
                text("""
                SELECT id
                FROM asset_inventory
                WHERE it_asset_no = :it_asset_no
                  AND id != :id
                LIMIT 1
                """),
                {
                    "it_asset_no": it_asset_no,
                    "id": asset_id
                }
            ).fetchone()

            if exists:
                raise HTTPException(status_code=400, detail="IT资产编号不能重复")

        db.execute(
            text("""
            UPDATE asset_inventory
            SET it_asset_no = :it_asset_no,
                asset_label = :asset_label
            WHERE id = :id
            """),
            {
                "it_asset_no": it_asset_no,
                "asset_label": asset_label,
                "id": asset_id
            }
        )

        if asset[1]:
            db.execute(
                text("""
                UPDATE stock_transaction
                SET it_asset_no = :it_asset_no
                WHERE serial_no = :serial_no
                """),
                {
                    "it_asset_no": it_asset_no,
                    "serial_no": asset[1]
                }
            )

        record_log(
            db,
            username="admin",
            module="资产盘点",
            action="编辑资产",
            detail=f"资产ID:{asset_id}, 序列号:{asset[1]}, IT资产编号:{it_asset_no}, 资产标签:{asset_label}"
        )

        db.commit()

        return {"msg": "修改成功"}

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/asset-inventory/{asset_id}/discard")
def discard_asset_inventory(asset_id: int, data: dict, db: Session = Depends(get_db)):
    try:
        asset = db.execute(
            text("""
            SELECT id, serial_no
            FROM asset_inventory
            WHERE id = :id
            """),
            {"id": asset_id}
        ).fetchone()

        if not asset:
            raise HTTPException(status_code=404, detail="资产不存在")

        discard_reason = data.get("discard_reason", "")
        discard_reason = discard_reason.strip() if discard_reason else ""

        if not discard_reason:
            raise HTTPException(status_code=400, detail="废弃原因不能为空")

        db.execute(
            text("""
            UPDATE asset_inventory
            SET category = :category,
                discard_reason = :discard_reason
            WHERE id = :id
            """),
            {
                "category": "废弃",
                "discard_reason": discard_reason,
                "id": asset_id
            }
        )

        record_log(
            db,
            username="admin",
            module="资产盘点",
            action="废弃资产",
            detail=f"资产ID:{asset_id}, 序列号:{asset[1]}, 废弃原因:{discard_reason}"
        )

        db.commit()

        return {"msg": "废弃成功"}

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/in/bulk-upload")
def bulk_upload_stock_in(data: dict, db: Session = Depends(get_db)):
    try:
        items = data.get("items", [])

        if not items:
            raise HTTPException(status_code=400, detail="没有可上传的数据")

        valid_items = []
        failed_items = []
        serial_no_set = set()

        for index, upload_item in enumerate(items):
            row_no = index + 1
            system_name = str(upload_item.get("system_name", "")).strip()
            item_name = str(upload_item.get("item_name", "")).strip()
            serial_no = str(upload_item.get("serial_no", "")).strip()
            quantity_value = upload_item.get("quantity", "")

            error_msg = ""
            quantity = 0

            if not system_name:
                error_msg = "系统不能为空"
            elif not item_name:
                error_msg = "物品不能为空"
            elif quantity_value in [None, ""]:
                error_msg = "数量不能为空"
            else:
                try:
                    quantity_float = float(quantity_value)
                    quantity = int(quantity_float)

                    if quantity_float != quantity:
                        error_msg = "数量必须是整数"
                    elif quantity <= 0:
                        error_msg = "数量必须大于0"
                except Exception:
                    error_msg = "数量必须是数字"

            item = None

            if not error_msg:
                item = db.query(models.Item).filter(
                    models.Item.system_name == system_name,
                    models.Item.item_name == item_name
                ).first()

                if not item:
                    error_msg = "系统、物品与商品管理页面不一致"

            if not error_msg:
                if item.is_asset == "Y" and quantity != 1:
                    error_msg = "资产物品数量必须为1"

            if not error_msg:
                if item.is_asset == "Y":
                    if not serial_no:
                        error_msg = "资产物品序列号不能为空"
                    else:
                        if serial_no in serial_no_set:
                            error_msg = f"Excel内序列号重复：{serial_no}"
                        else:
                            exists_stock_serial_no = db.execute(
                                text("""
                                SELECT id
                                FROM stock_transaction
                                WHERE serial_no = :serial_no
                                LIMIT 1
                                """),
                                {"serial_no": serial_no}
                            ).fetchone()

                            if exists_stock_serial_no:
                                error_msg = f"序列号已存在：{serial_no}"

                            exists_asset_serial_no = db.execute(
                                text("""
                                SELECT id
                                FROM asset_inventory
                                WHERE serial_no = :serial_no
                                LIMIT 1
                                """),
                                {"serial_no": serial_no}
                            ).fetchone()

                            if exists_asset_serial_no:
                                error_msg = f"资产盘点中序列号已存在：{serial_no}"
                else:
                    serial_no = "N/A"

            if error_msg:
                failed_items.append({
                    "row_no": row_no,
                    "system_name": system_name,
                    "item_name": item_name,
                    "serial_no": serial_no,
                    "quantity": quantity_value,
                    "error_msg": error_msg
                })
                continue

            if item.is_asset == "Y":
                serial_no_set.add(serial_no)

            valid_items.append({
                "item": item,
                "system_name": system_name,
                "item_name": item_name,
                "serial_no": serial_no,
                "quantity": quantity
            })

        for upload_item in valid_items:
            item = upload_item["item"]
            system_name = upload_item["system_name"]
            item_name = upload_item["item_name"]
            serial_no = upload_item["serial_no"]
            quantity = upload_item["quantity"]

            trx = models.StockTransaction(
                transaction_no=str(uuid.uuid4()),
                transaction_type="IN",
                item_id=item.id,
                quantity=quantity,
                serial_no=serial_no,
                it_asset_no="",
                out_location="",
                operator_name=data.get("operator_name", ""),
                create_time=get_beijing_time()
            )

            db.add(trx)

            if item.is_asset == "Y":
                db.execute(
                    text("""
                    INSERT INTO asset_inventory (
                        category,
                        it_asset_no,
                        system_name,
                        item_name,
                        serial_no,
                        asset_label,
                        discard_reason,
                        create_time
                    )
                    VALUES (
                        :category,
                        :it_asset_no,
                        :system_name,
                        :item_name,
                        :serial_no,
                        :asset_label,
                        :discard_reason,
                        :create_time
                    )
                    """),
                    {
                        "category": "库存",
                        "it_asset_no": "",
                        "system_name": system_name,
                        "item_name": item_name,
                        "serial_no": serial_no,
                        "asset_label": "N",
                        "discard_reason": "",
                        "create_time": get_beijing_time()
                    }
                )

        if valid_items:
            record_log(
                db,
                username="admin",
                module="入库出库",
                action="批量入库",
                detail=f"批量入库成功数量:{len(valid_items)}, 失败数量:{len(failed_items)}"
            )

        failed_excel_base64 = build_failed_excel_base64(failed_items)

        db.commit()

        return {
            "msg": "批量上传完成",
            "success_count": len(valid_items),
            "failed_count": len(failed_items),
            "failed_items": failed_items,
            "failed_excel_filename": "批量上传失败数据.xlsx" if failed_items else "",
            "failed_excel_base64": failed_excel_base64,
            "can_export_failed": True if failed_items else False
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/asset-inventory/bulk-upload")
def bulk_upload_asset_inventory(data: dict, db: Session = Depends(get_db)):
    try:
        items = data.get("items", [])

        if not items:
            raise HTTPException(status_code=400, detail="没有可上传的数据")

        it_asset_no_set = set()
        serial_no_set = set()

        for index, item in enumerate(items):
            it_asset_no = str(item.get("it_asset_no", "")).strip()
            system_name = str(item.get("system_name", "")).strip()
            item_name = str(item.get("item_name", "")).strip()
            serial_no = str(item.get("serial_no", "")).strip()
            asset_label = str(item.get("asset_label", "")).strip()

            if not it_asset_no or not system_name or not item_name or not serial_no or not asset_label:
                raise HTTPException(
                    status_code=400,
                    detail=f"第 {index + 1} 行存在空值，所有列均不能为空"
                )

            if asset_label not in ["Y", "N"]:
                raise HTTPException(
                    status_code=400,
                    detail=f"第 {index + 1} 行资产标签只能输入Y或N"
                )

            if it_asset_no in it_asset_no_set:
                raise HTTPException(
                    status_code=400,
                    detail=f"Excel内IT资产编号重复：{it_asset_no}"
                )

            if serial_no in serial_no_set:
                raise HTTPException(
                    status_code=400,
                    detail=f"Excel内序列号重复：{serial_no}"
                )

            it_asset_no_set.add(it_asset_no)
            serial_no_set.add(serial_no)

        for item in items:
            it_asset_no = str(item.get("it_asset_no", "")).strip()
            serial_no = str(item.get("serial_no", "")).strip()

            exists_it_asset_no = db.execute(
                text("""
                SELECT id
                FROM asset_inventory
                WHERE it_asset_no = :it_asset_no
                LIMIT 1
                """),
                {"it_asset_no": it_asset_no}
            ).fetchone()

            if exists_it_asset_no:
                raise HTTPException(
                    status_code=400,
                    detail=f"IT资产编号已存在：{it_asset_no}"
                )

            exists_serial_no = db.execute(
                text("""
                SELECT id
                FROM asset_inventory
                WHERE serial_no = :serial_no
                LIMIT 1
                """),
                {"serial_no": serial_no}
            ).fetchone()

            if exists_serial_no:
                raise HTTPException(
                    status_code=400,
                    detail=f"序列号已存在：{serial_no}"
                )

        for item in items:
            db.execute(
                text("""
                INSERT INTO asset_inventory (
                    category,
                    it_asset_no,
                    system_name,
                    item_name,
                    serial_no,
                    asset_label,
                    discard_reason,
                    create_time
                )
                VALUES (
                    :category,
                    :it_asset_no,
                    :system_name,
                    :item_name,
                    :serial_no,
                    :asset_label,
                    :discard_reason,
                    :create_time
                )
                """),
                {
                    "category": "使用中",
                    "it_asset_no": str(item.get("it_asset_no", "")).strip(),
                    "system_name": str(item.get("system_name", "")).strip(),
                    "item_name": str(item.get("item_name", "")).strip(),
                    "serial_no": str(item.get("serial_no", "")).strip(),
                    "asset_label": str(item.get("asset_label", "")).strip(),
                    "discard_reason": "",
                    "create_time": get_beijing_time()
                }
            )

        record_log(
            db,
            username="admin",
            module="资产盘点",
            action="批量上传",
            detail=f"批量上传资产数量:{len(items)}"
        )

        db.commit()

        return {"msg": "批量上传成功"}

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))