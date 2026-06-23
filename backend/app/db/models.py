from sqlalchemy import Column, Integer, String, DateTime
from app.db.database import Base
from datetime import datetime


class OperationLog(Base):
    __tablename__ = "operation_log"

    id = Column(Integer, primary_key=True)
    username = Column(String)
    module = Column(String)
    action = Column(String)
    detail = Column(String)
    create_time = Column(DateTime, default=datetime.utcnow)


class User(Base):
    __tablename__ = "sys_user"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True)
    name = Column(String)
    password_hash = Column(String)
    role_id = Column(Integer)


class Role(Base):
    __tablename__ = "sys_role"

    id = Column(Integer, primary_key=True)
    name = Column(String, unique=True)


class Permission(Base):
    __tablename__ = "sys_permission"

    id = Column(Integer, primary_key=True)
    code = Column(String, unique=True)
    name = Column(String)


class RolePermission(Base):
    __tablename__ = "sys_role_permission"

    id = Column(Integer, primary_key=True)
    role_id = Column(Integer)
    permission_id = Column(Integer)


class Item(Base):
    __tablename__ = "item_master"

    id = Column(Integer, primary_key=True, index=True)
    item_code = Column(String, unique=True)
    system_name = Column(String)
    item_name = Column(String)
    item_usage = Column(String)
    unit = Column(String, default="个")
    is_asset = Column(String)
    safety_stock = Column(Integer, default=0)


class StockTransaction(Base):
    __tablename__ = "stock_transaction"

    id = Column(Integer, primary_key=True, index=True)
    transaction_no = Column(String, unique=True)
    transaction_type = Column(String)
    item_id = Column(Integer)
    quantity = Column(Integer)
    serial_no = Column(String)

    # ✅ 新增：IT资产编号
    it_asset_no = Column(String, default="")

    # ✅ 新增：出库位置
    out_location = Column(String, default="")

    create_time = Column(DateTime, default=datetime.utcnow)
    operator_name = Column(String)


class AssetInventory(Base):
    __tablename__ = "asset_inventory"

    id = Column(Integer, primary_key=True, index=True)
    category = Column(String, default="库存")
    it_asset_no = Column(String, default="")
    system_name = Column(String)
    item_name = Column(String)
    serial_no = Column(String)
    asset_label = Column(String, default="N")
    discard_reason = Column(String, default="")
    create_time = Column(DateTime, default=datetime.utcnow)