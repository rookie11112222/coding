import { useEffect, useState } from "react";
import { Table } from "antd";
import request from "../api/request";

export default function Log() {
  const [data, setData] = useState([]);

  useEffect(() => {
    request.get("/log").then((res) => setData(res.data));
  }, []);

  return (
    <Table
      rowKey="id"
      dataSource={data}
      columns={[
        { title: "用户", dataIndex: "username", align: "center" as const },
        { title: "模块", dataIndex: "module", align: "center" as const },
        { title: "操作", dataIndex: "action", align: "center" as const },
        { title: "时间", dataIndex: "create_time", align: "center" as const },
      ]}
    />
  );
}
