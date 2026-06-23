import { useEffect, useState, useMemo, useCallback } from "react";
import {
  Table,
  Button,
  Modal,
  Input,
  Form,
  message,
  Select,
  Popconfirm,
  InputNumber,
} from "antd";
import request from "../api/request";
import * as XLSX from "xlsx";

const { Option } = Select;

export default function Item() {
  const [data, setData] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [current, setCurrent] = useState<any>(null);

  // ✅ 新增：搜索状态
  const [searchValues, setSearchValues] = useState<any>({});
  const [searchForm] = Form.useForm();

  const [form] = Form.useForm();

  // ✅ 加载商品
  const load = useCallback(async () => {
    const res = await request.get("/items");
    setData([...res.data].reverse());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // ✅ 新增：搜索
  const handleSearch = useCallback(async () => {
    const values = await searchForm.validateFields();
    setSearchValues(values);
  }, [searchForm]);

  // ✅ 新增：过滤数据
  const filteredData = useMemo(() => {
    return data.filter((item) => {
      if (
        searchValues.system_name &&
        !String(item.system_name || "")
          .toLowerCase()
          .includes(String(searchValues.system_name).toLowerCase())
      ) {
        return false;
      }

      if (
        searchValues.item_name &&
        !String(item.item_name || "")
          .toLowerCase()
          .includes(String(searchValues.item_name).toLowerCase())
      ) {
        return false;
      }

      if (searchValues.is_asset && item.is_asset !== searchValues.is_asset) {
        return false;
      }

      return true;
    });
  }, [data, searchValues]);

  // ✅ 新增
  const handleAdd = useCallback(() => {
    setIsEdit(false);
    setOpen(true);

    setTimeout(() => {
      form.resetFields();
    }, 0);
  }, [form]);

  // ✅ 编辑
  const handleEdit = useCallback(
    (row: any) => {
      setIsEdit(true);
      setCurrent(row);
      setOpen(true);
      form.setFieldsValue(row);
    },
    [form]
  );

  // ✅ 删除
  const handleDelete = useCallback(
    async (id: number) => {
      await request.delete(`/items/${id}`);
      message.success("删除成功 ✅");
      load();
    },
    [load]
  );

  const handleCancel = useCallback(() => {
    setOpen(false);
  }, []);

  // ✅ 提交
  const handleSubmit = useCallback(async () => {
    let values: any;

    try {
      values = await form.validateFields();
    } catch {
      handleCancel();
      return;
    }

    try {
      if (isEdit) {
        await request.put(`/items/${current.id}`, values);
        message.success("修改成功 ✅");
      } else {
        await request.post("/items", values);
        message.success("新增成功 ✅");
      }

      handleCancel();
      load();
    } catch {
      message.error("操作失败");
    }
  }, [form, handleCancel, isEdit, current, load]);

  // ✅ Excel 导出
  const handleExportExcel = useCallback(() => {
    if (!data || data.length === 0) {
      message.warning("没有可导出的商品数据");
      return;
    }

    const exportData = data.map((item) => ({
      系统: item.system_name || "",
      名称: item.item_name || "",
      资产与否: item.is_asset || "",
      安全库存数量: item.safety_stock ?? "",
      描述: item.item_usage || "",
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "商品列表");

    XLSX.writeFile(workbook, "商品列表.xlsx");

    message.success("Excel导出成功");
  }, [data]);

  // ✅ 表格操作按钮样式
  const buttonStyle = {
    height: 32,
    borderRadius: 6,
    borderColor: "#7c3aed",
    background: "#7c3aed",
    color: "#fff",
    fontWeight: 500,
  };

  const modalButtonStyle = {
    width: 80,
    height: 32,
    borderRadius: 6,
    borderColor: "#7c3aed",
    background: "#7c3aed",
    color: "#fff",
    fontWeight: 500,
  };

  const popconfirmButtonStyle = {
    width: 64,
    height: 30,
    borderRadius: 6,
    borderColor: "#7c3aed",
    background: "#7c3aed",
    color: "#fff",
    fontWeight: 500,
  };

  const columns = useMemo(
    () => [
      { title: "系统", dataIndex: "system_name", align: "center" as const },
      { title: "名称", dataIndex: "item_name", align: "center" as const },
      { title: "资产与否", dataIndex: "is_asset", align: "center" as const },
      {
        title: "安全库存数量",
        dataIndex: "safety_stock",
        align: "center" as const,
      },
      { title: "描述", dataIndex: "item_usage", align: "center" as const },
      {
        title: "操作",
        align: "center" as const,
        render: (_: any, row: any) => (
          <>
            <Button style={buttonStyle} onClick={() => handleEdit(row)}>
              编辑
            </Button>

            <Popconfirm
              title="确定删除？"
              okText="确认"
              cancelText="取消"
              okButtonProps={{ style: popconfirmButtonStyle }}
              cancelButtonProps={{ style: popconfirmButtonStyle }}
              onConfirm={() => handleDelete(row.id)}
            >
              <Button style={{ ...buttonStyle, marginLeft: 8 }}>删除</Button>
            </Popconfirm>
          </>
        ),
      },
    ],
    [handleEdit, handleDelete]
  );

  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 20,
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: 20,
            fontWeight: 600,
            color: "#111",
          }}
        >
          商品管理
        </h3>

        <div>
          <Button
            type="primary"
            onClick={handleAdd}
            style={{
              height: 36,
              borderRadius: 6,
              borderColor: "#7c3aed",
              background: "#7c3aed",
              color: "#fff",
              fontWeight: 500,
            }}
          >
            新增商品
          </Button>

          <Button
            style={{
              marginLeft: 10,
              height: 36,
              borderRadius: 6,
              borderColor: "#7c3aed",
              background: "#7c3aed",
              color: "#fff",
              fontWeight: 500,
            }}
            onClick={handleExportExcel}
          >
            Excel导出
          </Button>
        </div>
      </div>

      {/* ✅ 搜索卡片 */}
      <div
        style={{
          border: "1px solid #eaeaea",
          borderRadius: 12,
          padding: 16,
          marginBottom: 16,
          background: "#fff",
        }}
      >
        <Form form={searchForm} layout="inline">
          <Form.Item name="system_name" label="系统">
            <Input style={{ width: 140 }} placeholder="请输入" />
          </Form.Item>

          <Form.Item name="item_name" label="名称">
            <Input style={{ width: 140 }} placeholder="请输入" />
          </Form.Item>

          <Form.Item name="is_asset" label="资产与否">
            <Select allowClear style={{ width: 120 }} placeholder="请选择">
              <Option value="Y">Y</Option>
              <Option value="N">N</Option>
            </Select>
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              onClick={handleSearch}
              style={{
                height: 36,
                borderRadius: 6,
                borderColor: "#7c3aed",
                background: "#7c3aed",
                color: "#fff",
                fontWeight: 500,
              }}
            >
              搜索
            </Button>
          </Form.Item>
        </Form>
      </div>

      <Table
        rowKey="id"
        dataSource={filteredData}
        style={{ marginTop: 10 }}
        columns={columns}
      />

      <Modal
        title={isEdit ? "编辑商品" : "新增商品"}
        open={open}
        onCancel={handleCancel}
        forceRender
        transitionName=""
        maskTransitionName=""
        footer={[
          <Button key="confirm" style={modalButtonStyle} onClick={handleSubmit}>
            确认
          </Button>,
          <Button
            key="cancel"
            style={{ ...modalButtonStyle, marginLeft: 8 }}
            onClick={handleCancel}
          >
            取消
          </Button>,
        ]}
      >
        <Form form={form}>
          <Form.Item
            name="system_name"
            label="系统"
            rules={[{ required: true }]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="item_name"
            label="名称"
            rules={[{ required: true }]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="is_asset"
            label="资产与否"
            rules={[{ required: true }]}
          >
            <Select disabled={isEdit}>
              <Option value="Y">Y</Option>
              <Option value="N">N</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="safety_stock"
            label="安全库存数量"
            rules={[
              { required: true, message: "请输入安全库存数量" },
              {
                validator: (_, value) => {
                  if (value === undefined || value === null || value === "") {
                    return Promise.reject("请输入安全库存数量");
                  }
                  if (Number(value) <= 0) {
                    return Promise.reject("安全库存数量不能为0");
                  }
                  return Promise.resolve();
                },
              },
            ]}
          >
            <InputNumber
              min={1}
              precision={0}
              style={{ width: "100%" }}
              placeholder="请输入大于0的整数"
            />
          </Form.Item>

          <Form.Item name="item_usage" label="描述">
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}