import { useEffect, useState, useMemo, useCallback } from "react";
import { Table, Button, message, Modal, Form, Input, Select, Upload } from "antd";
import request from "../api/request";
import * as XLSX from "xlsx";

const { Option } = Select;

export default function InventoryCheck() {
  const [data, setData] = useState<any[]>([]);

  const [editOpen, setEditOpen] = useState(false);
  const [current, setCurrent] = useState<any>(null);

  // ✅ 批量上传弹窗
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<any>(null);
  const [uploadFilePath, setUploadFilePath] = useState("");

  // ✅ 废弃确认弹窗
  const [discardOpen, setDiscardOpen] = useState(false);
  const [discardCurrent, setDiscardCurrent] = useState<any>(null);
  const [discardReason, setDiscardReason] = useState("");

  // ✅ 搜索条件
  const [searchValues, setSearchValues] = useState<any>({});

  const [form] = Form.useForm();
  const [searchForm] = Form.useForm();

  // ✅ 从 asset_inventory 表读取资产盘点数据
  const load = useCallback(async () => {
    const res = await request.get("/stock/asset-inventory");
    setData(res.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // ✅ 搜索
  const handleSearch = useCallback(async () => {
    const values = await searchForm.validateFields();
    setSearchValues(values);
  }, [searchForm]);

  // ✅ 搜索后的数据
  const filteredData = useMemo(() => {
    return data.filter((item: any) => {
      if (searchValues.category && item.category !== searchValues.category) {
        return false;
      }

      if (
        searchValues.it_asset_no &&
        !String(item.it_asset_no || "")
          .toLowerCase()
          .includes(String(searchValues.it_asset_no).toLowerCase())
      ) {
        return false;
      }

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

      if (
        searchValues.serial_no &&
        !String(item.serial_no || "")
          .toLowerCase()
          .includes(String(searchValues.serial_no).toLowerCase())
      ) {
        return false;
      }

      if (
        searchValues.asset_label &&
        item.asset_label !== searchValues.asset_label
      ) {
        return false;
      }

      return true;
    });
  }, [data, searchValues]);

  // ✅ Excel 导出
  const handleExportExcel = useCallback(() => {
    if (!data || data.length === 0) {
      message.warning("没有可导出的资产数据");
      return;
    }

    const exportData = data.map((item: any) => ({
      分类: item.category || "库存",
      IT资产编号: item.it_asset_no || "",
      系统: item.system_name || "",
      名称: item.item_name || "",
      序列号: item.serial_no || "",
      资产标签: item.asset_label || "N",
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "资产盘点");

    XLSX.writeFile(workbook, "资产盘点.xlsx");

    message.success("Excel导出成功");
  }, [data]);

  // ✅ 模板下载
  const handleTemplateDownload = useCallback(() => {
    const templateData = [
      {
        IT资产编号: "",
        系统: "",
        名称: "",
        序列号: "",
        资产标签: "N",
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "资产盘点模板");

    XLSX.writeFile(workbook, "资产盘点批量上传模板.xlsx");

    message.success("模板下载成功");
  }, []);

  // ✅ 批量上传按钮
  const handleUploadOpen = useCallback(() => {
    setUploadOpen(true);
    setUploadFile(null);
    setUploadFilePath("");
  }, []);

  const handleUploadCancel = useCallback(() => {
    setUploadOpen(false);
    setUploadFile(null);
    setUploadFilePath("");
  }, []);

  const handleUploadSubmit = useCallback(() => {
    if (!uploadFile) {
      message.warning("请选择文件");
      return;
    }

    const reader = new FileReader();

    reader.onload = async (e: any) => {
      try {
        const buffer = e.target.result;
        const workbook = XLSX.read(buffer, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];

        const rows: any[] = XLSX.utils.sheet_to_json(worksheet, {
          defval: "",
        });

        if (!rows || rows.length === 0) {
          message.error("上传的Excel没有数据");
          return;
        }

        const requiredColumns = [
          "IT资产编号",
          "系统",
          "名称",
          "序列号",
          "资产标签",
        ];

        for (const col of requiredColumns) {
          if (!Object.prototype.hasOwnProperty.call(rows[0], col)) {
            message.error(`上传的Excel缺少列：${col}`);
            return;
          }
        }

        const itAssetNoSet = new Set<string>();
        const serialNoSet = new Set<string>();

        const uploadData = rows.map((row, index) => {
          const itAssetNo = String(row["IT资产编号"] || "").trim();
          const systemName = String(row["系统"] || "").trim();
          const itemName = String(row["名称"] || "").trim();
          const serialNo = String(row["序列号"] || "").trim();
          const assetLabel = String(row["资产标签"] || "").trim();

          if (!itAssetNo || !systemName || !itemName || !serialNo || !assetLabel) {
            throw new Error(`第 ${index + 2} 行存在空值，所有列均不能为空`);
          }

          if (assetLabel !== "Y" && assetLabel !== "N") {
            throw new Error(`第 ${index + 2} 行资产标签只能输入Y或N`);
          }

          if (itAssetNoSet.has(itAssetNo)) {
            throw new Error(`Excel内IT资产编号重复：${itAssetNo}`);
          }

          if (serialNoSet.has(serialNo)) {
            throw new Error(`Excel内序列号重复：${serialNo}`);
          }

          itAssetNoSet.add(itAssetNo);
          serialNoSet.add(serialNo);

          return {
            category: "使用中",
            it_asset_no: itAssetNo,
            system_name: systemName,
            item_name: itemName,
            serial_no: serialNo,
            asset_label: assetLabel,
          };
        });

        await request.post("/stock/asset-inventory/bulk-upload", {
          items: uploadData,
        });

        message.success("批量上传成功");

        handleUploadCancel();
        load();
      } catch (err: any) {
        const detail = err?.response?.data?.detail;
        message.error(detail || err?.message || "批量上传失败");
      }
    };

    reader.readAsArrayBuffer(uploadFile);
  }, [uploadFile, handleUploadCancel, load]);

  // ✅ 按钮样式：参考 Excel导出按钮
  const actionButtonStyle = {
    height: 32,
    borderRadius: 6,
    borderColor: "#7c3aed",
    background: "#7c3aed",
    color: "#fff",
    fontWeight: 500,
  };

  // ✅ 页面顶部按钮样式
  const topButtonStyle = {
    height: 36,
    borderRadius: 6,
    borderColor: "#7c3aed",
    background: "#7c3aed",
    color: "#fff",
    fontWeight: 500,
  };

  // ✅ 禁用按钮样式：灰色
  const disabledButtonStyle = {
    height: 32,
    borderRadius: 6,
    borderColor: "#bfbfbf",
    background: "#bfbfbf",
    color: "#fff",
    fontWeight: 500,
    cursor: "not-allowed",
  };

  // ✅ 弹窗按钮样式：确认 / 取消大小一致
  const modalButtonStyle = {
    width: 80,
    height: 32,
    borderRadius: 6,
    borderColor: "#7c3aed",
    background: "#7c3aed",
    color: "#fff",
    fontWeight: 500,
  };

  // ✅ 编辑按钮
  const handleEdit = useCallback(
    (row: any) => {
      if (row.category === "废弃") {
        return;
      }

      setCurrent(row);
      setEditOpen(true);

      setTimeout(() => {
        form.setFieldsValue({
          it_asset_no: row.it_asset_no || "",
          system_name: row.system_name || "",
          item_name: row.item_name || "",
          serial_no: row.serial_no || "",
          asset_label: row.asset_label || "N",
        });
      }, 0);
    },
    [form]
  );

  const handleEditCancel = useCallback(() => {
    setEditOpen(false);
    setCurrent(null);
  }, []);

  // ✅ 编辑提交：只保存 IT资产编号、资产标签
  const handleEditSubmit = useCallback(async () => {
    let values: any;

    try {
      values = await form.validateFields();
    } catch {
      handleEditCancel();
      return;
    }

    try {
      await request.put(`/stock/asset-inventory/${current.id}`, {
        it_asset_no: values.it_asset_no,
        asset_label: values.asset_label,
      });

      message.success("修改成功");

      handleEditCancel();
      load();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      message.error(detail || "修改失败");
    }
  }, [form, current, handleEditCancel, load]);

  // ✅ 废弃按钮
  const handleDiscard = useCallback((row: any) => {
    if (row.category === "废弃" || row.category === "库存") {
      return;
    }

    setDiscardCurrent(row);
    setDiscardReason("");
    setDiscardOpen(true);
  }, []);

  const handleDiscardCancel = useCallback(() => {
    setDiscardOpen(false);
    setDiscardCurrent(null);
    setDiscardReason("");
  }, []);

  const handleDiscardSubmit = useCallback(async () => {
    if (!discardCurrent) {
      handleDiscardCancel();
      return;
    }

    const reason = discardReason.trim();

    if (!reason) {
      message.warning("请输入废弃原因");
      return;
    }

    try {
      await request.put(`/stock/asset-inventory/${discardCurrent.id}/discard`, {
          discard_reason: reason,
      });

      setData((prev: any[]) =>
        prev.map((item: any) =>
          item.id === discardCurrent.id
            ? {
                ...item,
                category: "废弃",
                discard_reason: reason,
              }
            : item
        )
      );

      message.success("废弃成功");
      handleDiscardCancel();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      message.error(detail || "废弃失败");
    }
  }, [discardCurrent, discardReason, handleDiscardCancel]);

  const columns = useMemo(
    () => [
      {
        title: "分类",
        dataIndex: "category",
        align: "center" as const,
        render: (_: any, row: any) => row.category || "库存",
      },
      {
        title: "IT资产编号",
        dataIndex: "it_asset_no",
        align: "center" as const,
        render: (_: any, row: any) => row.it_asset_no || "",
      },
      {
        title: "系统",
        dataIndex: "system_name",
        align: "center" as const,
      },
      {
        title: "名称",
        dataIndex: "item_name",
        align: "center" as const,
      },
      {
        title: "序列号",
        dataIndex: "serial_no",
        align: "center" as const,
        render: (_: any, row: any) => row.serial_no || "",
      },
      {
        title: "资产标签",
        dataIndex: "asset_label",
        align: "center" as const,
        render: (_: any, row: any) => row.asset_label || "N",
      },
      {
        title: "操作",
        align: "center" as const,
        render: (_: any, row: any) => {
          const isDiscarded = row.category === "废弃";
          const isStock = row.category === "库存";

          const editDisabled = isDiscarded;
          const discardDisabled = isDiscarded || isStock;

          if (isDiscarded) {
            return (
              <Button style={disabledButtonStyle} disabled>
                {row.discard_reason || "废弃原因"}
              </Button>
            );
          }

          return (
            <>
              <Button
                style={editDisabled ? disabledButtonStyle : actionButtonStyle}
                disabled={editDisabled}
                onClick={() => handleEdit(row)}
              >
                编辑
              </Button>

              <Button
                style={{
                  ...(discardDisabled ? disabledButtonStyle : actionButtonStyle),
                  marginLeft: 8,
                }}
                disabled={discardDisabled}
                onClick={() => handleDiscard(row)}
              >
                废弃
              </Button>
            </>
          );
        },
      },
    ],
    [handleEdit, handleDiscard]
  );

  return (
    <>
      <style>
        {`
          .missing-asset-info-row td {
            background-color: #fff3b0 !important;
          }

          .discard-asset-row td {
            background-color: #d9d9d9 !important;
          }
        `}
      </style>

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
          资产盘点
        </h3>

        <div>
          <Button style={topButtonStyle} onClick={handleUploadOpen}>
            批量上传
          </Button>

          <Button
            style={{
              ...topButtonStyle,
              marginLeft: 10,
            }}
            onClick={handleExportExcel}
          >
            Excel导出
          </Button>
        </div>
      </div>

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
          <Form.Item name="category" label="分类">
            <Select allowClear style={{ width: 120 }} placeholder="请选择">
              <Option value="使用中">使用中</Option>
              <Option value="库存">库存</Option>
              <Option value="废弃">废弃</Option>
            </Select>
          </Form.Item>

          <Form.Item name="it_asset_no" label="IT资产编号">
            <Input style={{ width: 140 }} placeholder="请输入" />
          </Form.Item>

          <Form.Item name="system_name" label="系统">
            <Input style={{ width: 120 }} placeholder="请输入" />
          </Form.Item>

          <Form.Item name="item_name" label="名称">
            <Input style={{ width: 120 }} placeholder="请输入" />
          </Form.Item>

          <Form.Item name="serial_no" label="序列号">
            <Input style={{ width: 140 }} placeholder="请输入" />
          </Form.Item>

          <Form.Item name="asset_label" label="资产标签">
            <Select allowClear style={{ width: 100 }} placeholder="请选择">
              <Option value="Y">Y</Option>
              <Option value="N">N</Option>
            </Select>
          </Form.Item>

          <Form.Item>
            <Button style={topButtonStyle} onClick={handleSearch}>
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
        rowClassName={(record: any) => {
          if (record.category === "废弃") {
            return "discard-asset-row";
          }

          if (!record.it_asset_no || !record.asset_label) {
            return "missing-asset-info-row";
          }

          return "";
        }}
      />

      <Modal
        title="编辑资产"
        open={editOpen}
        onCancel={handleEditCancel}
        forceRender
        transitionName=""
        maskTransitionName=""
        footer={[
          <Button
            key="confirm"
            style={modalButtonStyle}
            onClick={handleEditSubmit}
          >
            确认
          </Button>,
          <Button
            key="cancel"
            style={{ ...modalButtonStyle, marginLeft: 8 }}
            onClick={handleEditCancel}
          >
            取消
          </Button>,
        ]}
      >
        <Form form={form}>
          <Form.Item name="it_asset_no" label="IT资产编号">
            <Input />
          </Form.Item>

          <Form.Item name="system_name" label="系统">
            <Input disabled />
          </Form.Item>

          <Form.Item name="item_name" label="名称">
            <Input disabled />
          </Form.Item>

          <Form.Item name="serial_no" label="序列号">
            <Input disabled />
          </Form.Item>

          <Form.Item
            name="asset_label"
            label="资产标签"
            rules={[{ required: true, message: "请选择资产标签" }]}
          >
            <Select>
              <Option value="Y">Y</Option>
              <Option value="N">N</Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="废弃原因"
        open={discardOpen}
        onCancel={handleDiscardCancel}
        forceRender
        transitionName=""
        maskTransitionName=""
        footer={[
          <Button
            key="confirm"
            style={modalButtonStyle}
            onClick={handleDiscardSubmit}
          >
            确认
          </Button>,
          <Button
            key="cancel"
            style={{ ...modalButtonStyle, marginLeft: 8 }}
            onClick={handleDiscardCancel}
          >
            取消
          </Button>,
        ]}
      >
        <Input
          value={discardReason}
          onChange={(e) => setDiscardReason(e.target.value)}
          placeholder="请输入废弃原因"
        />
      </Modal>

      <Modal
        title="批量上传"
        open={uploadOpen}
        onCancel={handleUploadCancel}
        forceRender
        transitionName=""
        maskTransitionName=""
        footer={null}
      >
        <div
          style={{
            marginBottom: 16,
            textAlign: "left",
          }}
        >
          <Button style={topButtonStyle} onClick={handleTemplateDownload}>
            模板下载
          </Button>
        </div>

        <div
          style={{
            border: "1px solid #d9d9d9",
            borderRadius: 8,
            padding: 16,
            marginBottom: 12,
            background: "#fafafa",
            textAlign: "left",
          }}
        >
          <Upload
            accept=".xlsx,.xls"
            beforeUpload={(file) => {
              const fileName = file.name || "";
              const isExcel =
                fileName.toLowerCase().endsWith(".xlsx") ||
                fileName.toLowerCase().endsWith(".xls");

              if (!isExcel) {
                message.error("只能上传Excel文件");
                return Upload.LIST_IGNORE;
              }

              setUploadFile(file);
              setUploadFilePath(
                (file as any).path ||
                  (file as any).webkitRelativePath ||
                  file.name ||
                  ""
              );

              return false;
            }}
            onRemove={() => {
              setUploadFile(null);
              setUploadFilePath("");
            }}
            maxCount={1}
          >
            <Button style={topButtonStyle}>选择文件</Button>
          </Upload>

          {uploadFilePath && (
            <div
              style={{
                marginTop: 10,
                color: "#666",
                fontSize: 13,
                wordBreak: "break-all",
                textAlign: "left",
              }}
            >
              {uploadFilePath}
            </div>
          )}
        </div>

        <div
          style={{
            marginBottom: 20,
            color: "#666",
            fontSize: 13,
            lineHeight: "20px",
          }}
        >
          <div>1. 上传的Excel里所有列均不能为空</div>
          <div>2. 资产标签只可输入Y或N</div>
        </div>

        <div
          style={{
            textAlign: "left",
          }}
        >
          <Button style={modalButtonStyle} onClick={handleUploadSubmit}>
            上传
          </Button>
        </div>
      </Modal>
    </>
  );
}


