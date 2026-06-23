from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import text
from fastapi.responses import StreamingResponse
from app.db.database import SessionLocal
from app.core.logger import record_log
from openpyxl import Workbook
import io

router = APIRouter(prefix="/report", tags=["报表"])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@router.get("/stock-summary")
def stock_summary(db: Session = Depends(get_db)):
    result = db.execute(text("""
    SELECT 
        m.id,
        m.item_code,
        m.system_name,
        m.item_name,
        m.unit,
        m.safety_stock,
        IFNULL(SUM(
            CASE 
                WHEN t.transaction_type = 'IN' THEN t.quantity
                WHEN t.transaction_type = 'OUT' THEN -t.quantity
                ELSE 0
            END
        ), 0) AS current_stock
    FROM item_master m
    LEFT JOIN stock_transaction t ON m.id = t.item_id
    GROUP BY m.id
    ORDER BY m.id
    """)).fetchall()

    data = []

    for row in result:
        current_stock = row[6] or 0
        safety_stock = row[5] or 0

        data.append({
            "item_id": row[0],
            "item_code": row[1],
            "system_name": row[2],
            "item_name": row[3],
            "unit": row[4],
            "safety_stock": safety_stock,
            "current_stock": current_stock,
            "need_buy": safety_stock - current_stock if current_stock < safety_stock else 0,
            "is_warning": current_stock < safety_stock
        })

    return data


@router.get("/stock-detail")
def stock_detail(
    item_id: int = None,
    db: Session = Depends(get_db)
):
    sql = """
    SELECT 
        t.id,
        t.transaction_no,
        t.transaction_type,
        t.item_id,
        m.system_name,
        m.item_name,
        m.unit,
        t.serial_no,
        t.quantity,
        t.operator_name,
        t.create_time
    FROM stock_transaction t
    LEFT JOIN item_master m ON t.item_id = m.id
    WHERE 1=1
    """

    params = {}

    if item_id:
        sql += " AND t.item_id = :item_id"
        params["item_id"] = item_id

    sql += " ORDER BY t.id DESC"

    result = db.execute(text(sql), params).fetchall()

    data = []

    for row in result:
        create_time = row[10]

        if create_time:
            create_time_text = str(create_time).split(".")[0]
        else:
            create_time_text = ""

        data.append({
            "id": row[0],
            "transaction_no": row[1],
            "transaction_type": "入库" if row[2] == "IN" else "出库",
            "item_id": row[3],
            "system_name": row[4],
            "item_name": row[5],
            "unit": row[6],
            "serial_no": row[7] or "N/A",
            "quantity": row[8],
            "operator_name": row[9],
            "create_time": create_time_text
        })

    return data


@router.get("/chart/stock")
def stock_chart(db: Session = Depends(get_db)):
    result = db.execute(text("""
    SELECT 
        m.item_name,
        IFNULL(SUM(
            CASE 
                WHEN t.transaction_type = 'IN' THEN t.quantity
                WHEN t.transaction_type = 'OUT' THEN -t.quantity
                ELSE 0
            END
        ), 0) AS current_stock
    FROM item_master m
    LEFT JOIN stock_transaction t ON m.id = t.item_id
    GROUP BY m.id
    ORDER BY m.id
    """)).fetchall()

    names = [row[0] for row in result]
    values = [row[1] for row in result]

    return {
        "names": names,
        "values": values
    }


@router.get("/export/stock-summary")
def export_stock_summary(db: Session = Depends(get_db)):
    result = db.execute(text("""
    SELECT 
        m.item_code,
        m.system_name,
        m.item_name,
        m.unit,
        m.safety_stock,
        IFNULL(SUM(
            CASE 
                WHEN t.transaction_type = 'IN' THEN t.quantity
                WHEN t.transaction_type = 'OUT' THEN -t.quantity
                ELSE 0
            END
        ), 0) AS current_stock
    FROM item_master m
    LEFT JOIN stock_transaction t ON m.id = t.item_id
    GROUP BY m.id
    ORDER BY m.id
    """)).fetchall()

    wb = Workbook()
    ws = wb.active
    ws.title = "库存汇总"

    ws.append([
        "系统",
        "物品",
        "单位",
        "安全库存",
        "当前库存",
        "需购买"
    ])

    for row in result:
        current_stock = row[5] or 0
        safety_stock = row[4] or 0
        need_buy = safety_stock - current_stock if current_stock < safety_stock else 0

        ws.append([
            row[1],
            row[2],
            row[3],
            safety_stock,
            current_stock,
            need_buy
        ])

    record_log(
        db,
        username="admin",
        module="库存现况",
        action="Excel导出",
        detail="导出库存汇总Excel"
    )

    db.commit()

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)

    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": "attachment; filename=stock_summary.xlsx"
        }
    )