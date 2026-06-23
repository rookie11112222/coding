from datetime import datetime, timedelta
from sqlalchemy import text


def get_beijing_time():
    return (datetime.utcnow() + timedelta(hours=8)).replace(microsecond=0)


def record_log(db, username, module, action, detail):
    db.execute(
        text("""
        INSERT INTO operation_log (username, module, action, detail, create_time)
        VALUES (:username, :module, :action, :detail, :create_time)
        """),
        {
            "username": username or "admin",
            "module": module,
            "action": action,
            "detail": detail,
            "create_time": get_beijing_time()
        }
    )