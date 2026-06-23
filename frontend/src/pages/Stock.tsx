import { useEffect, useState, useMemo } from "react";
import {
  Button,
  Table,
  Modal,
  Form,
  Select,
  InputNumber,
  Input,
  message,
  DatePicker,
  Upload,
} from "antd";
import request from "../api/request";
import * as XLSX from "xlsx";

const { Option } = Select;
const { Search } = Input;
const { RangePicker } = DatePicker;

export default function Stock() {
  const [data, setData] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"in" | "out">("in");
  const [selectedSystem, setSelectedSystem] = useState("");
  const [onlyNonAsset, setOnlyNonAsset] = useState(false);
  const [serialMatched, setSerialMatched] = useState(false);
  const [selectedItemIsAsset, setSelectedItemIsAsset] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // ✅ 批量上传弹窗
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<any>(null);
  const [uploadFilePath, setUploadFilePath] = useState("");

  const [form] = Form.useForm();
  const [exportForm] = Form.useForm();

  const loadItems = async () => {
    const res = await request.get("/items");
    setItems(res.data);
  };

  const loadTransactions = async () => {
    const res = await request.get("/stock/transactions");
    setData(res.data);
  };

  useEffect(() => {
    loadItems();
    loadTransactions();
  }, []);

  const handleOpen = (t: "in" | "out") => {
    setType(t);
    setOpen(true);

    setTimeout(() => {
      form.resetFields();
    }, 0);

    setSelectedSystem("");
    setOnlyNonAsset(false);
    setSerialMatched(false);
    setSelectedItemIsAsset(false);
  };

  const handleCancel = () => {
    setOpen(false);
  };

  const handleExportOpen = () => {
    setExportOpen(true);
    exportForm.resetFields();
  };

  const handleExportCancel = () => {
    setExportOpen(false);
  };

  // ✅ 批量上传
  const handleUploadOpen = () => {
    setUploadOpen(true);
    setUploadFile(null);
    setUploadFilePath("");
  };

  const handleUploadCancel = () => {
    setUploadOpen(false);
    setUploadFile(null);
    setUploadFilePath("");
  };

  // ✅ 不符合条件的数据单独导出
  const exportInvalidRows = (invalidRows: any[]) => {
    const exportRows = invalidRows.map((row) => ({
      行号: row.行号 ?? row.row_no ?? "",
      系统: row.系统 ?? row.system_name ?? "",
      物品: row.物品 ?? row.item_name ?? "",
      序列号: row.序列号 ?? row.serial_no ?? "",
      数量: row.数量 ?? row.quantity ?? "",
      失败原因: row.失败原因 ?? row.error_msg ?? "",
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "不符合条件的数据");
    XLSX.writeFile(workbook, "入库批量上传失败数据.xlsx");
  };

  const handleUploadSubmit = () => {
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

        const requiredColumns = ["系统", "物品", "序列号", "数量"];

        for (const col of requiredColumns) {
          if (!Object.prototype.hasOwnProperty.call(rows[0], col)) {
            message.error(`上传的Excel缺少列：${col}`);
            return;
          }
        }

        const validRows: any[] = [];
        const invalidRows: any[] = [];
        const excelSerialSet = new Set<string>();

        const existingSerialSet = new Set(
          data
            .map((d: any) => String(d.serial_no || "").trim())
            .filter((serial: string) => serial && serial !== "N/A")
        );

        rows.forEach((row, index) => {
          const systemName = String(row["系统"] || "").trim();
          const itemName = String(row["物品"] || "").trim();
          const rawSerialNo = String(row["序列号"] || "").trim();
          const quantityText = String(row["数量"] ?? "").trim();

          const failRow = {
            行号: index + 2,
            系统: systemName,
            物品: itemName,
            序列号: rawSerialNo,
            数量: quantityText,
            失败原因: "",
          };

          if (!systemName || !itemName || !quantityText) {
            failRow.失败原因 = "系统、物品、数量列不能为空";
            invalidRows.push(failRow);
            return;
          }

          const quantity = Number(quantityText);

          if (!Number.isInteger(quantity) || quantity <= 0) {
            failRow.失败原因 = "数量必须为大于0的整数";
            invalidRows.push(failRow);
            return;
          }

          const matchedItem = items.find(
            (item: any) =>
              item.system_name === systemName && item.item_name === itemName
          );

          if (!matchedItem) {
            failRow.失败原因 = "系统、物品和商品管理页面登记的数据不一致";
            invalidRows.push(failRow);
            return;
          }

          const isAsset = matchedItem.is_asset === "Y";

          if (isAsset && quantity !== 1) {
            failRow.失败原因 = "资产商品数量必须为1";
            invalidRows.push(failRow);
            return;
          }

          if (isAsset && !rawSerialNo) {
            failRow.失败原因 = "资产商品序列号不能为空";
            invalidRows.push(failRow);
            return;
          }

          const serialNo = isAsset ? rawSerialNo : "N/A";

          if (isAsset) {
            if (excelSerialSet.has(serialNo)) {
              failRow.失败原因 = `Excel内序列号重复：${serialNo}`;
              invalidRows.push(failRow);
              return;
            }

            if (existingSerialSet.has(serialNo)) {
              failRow.失败原因 = `序列号已存在：${serialNo}`;
              invalidRows.push(failRow);
              return;
            }

            excelSerialSet.add(serialNo);
          }

          validRows.push({
            system_name: systemName,
            item_name: itemName,
            serial_no: serialNo,
            quantity,
          });
        });

        if (validRows.length === 0) {
          if (invalidRows.length > 0) {
            exportInvalidRows(invalidRows);
          }

          message.error("没有符合条件的数据可上传，不符合条件的数据已导出");
          return;
        }

        const res = await request.post("/stock/in/bulk-upload", {
          items: validRows,
        });

        const backendFailedItems = res?.data?.failed_items || [];
        const allInvalidRows = [...invalidRows, ...backendFailedItems];

        if (allInvalidRows.length > 0) {
          exportInvalidRows(allInvalidRows);
        }

        const successCount = res?.data?.success_count ?? validRows.length;
        const failedCount = allInvalidRows.length;

        if (failedCount > 0) {
          message.warning(
            `成功上传 ${successCount} 条，不符合条件 ${failedCount} 条已导出`
          );
        } else {
          message.success(`批量上传成功，共上传 ${successCount} 条`);
        }

        handleUploadCancel();
        loadTransactions();
      } catch (err: any) {
        const detail = err?.response?.data?.detail;
        message.error(detail || err?.message || "批量上传失败");
      }
    };

    reader.readAsArrayBuffer(uploadFile);
  };

  // ✅ 模板下载
  const handleTemplateDownload = () => {
    const templateData = [
      {
        系统: "",
        物品: "",
        序列号: "",
        数量: "",
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "入库批量上传模板");
    XLSX.writeFile(workbook, "入库批量上传模板.xlsx");
    message.success("模板下载成功");
  };

  const handleSystemChange = (value: string) => {
    setSelectedSystem(value);
    form.setFieldsValue({
      item_id: undefined,
      serial_no: form.getFieldValue("serial_no"),
      it_asset_no: "",
      quantity: undefined,
    });

    setSelectedItemIsAsset(false);
  };

  const handleItemChange = (value: number) => {
    const item = items.find((i) => i.id === value);

    if (!item) {
      setSelectedItemIsAsset(false);
      return;
    }

    const isAsset = item.is_asset === "Y";
    setSelectedItemIsAsset(isAsset);

    if (type === "in" && isAsset) {
      form.setFieldsValue({
        quantity: 1,
      });
    }

    if (type === "in" && !isAsset) {
      form.setFieldsValue({
        quantity: undefined,
        it_asset_no: "",
      });
    }
  };

  const filteredItems = selectedSystem
    ? items.filter(
        (i) =>
          i.system_name === selectedSystem &&
          (!onlyNonAsset || i.is_asset === "N")
      )
    : [];

  const systemList = Array.from(
    new Set(
      items
        .filter((i) => !onlyNonAsset || i.is_asset === "N")
        .map((i) => i.system_name || "未分类")
    )
  );

  const handleSerialSearch = (value: string) => {
    const serial = value?.trim();

    if (!serial || serial.toUpperCase() === "N/A") {
      form.setFieldsValue({
        serial_no: "N/A",
        system_name: undefined,
        item_id: undefined,
        quantity: undefined,
      });

      setSelectedSystem("");
      setOnlyNonAsset(true);
      setSerialMatched(false);
      setSelectedItemIsAsset(false);

      message.info("序列号为空，已自动填充为 N/A，请选择非资产商品");
      return;
    }

    setOnlyNonAsset(false);

    const alreadyOut = data.some(
      (d) => d.category === "出库" && d.serial_no === serial
    );

    if (alreadyOut) {
      setSerialMatched(false);
      message.error("该序列号已出库，不能重复出库");
      return;
    }

    const matched = data.find(
      (d) => d.category === "入库" && d.serial_no === serial
    );

    if (!matched) {
      setSerialMatched(false);
      message.error("未查询到该序列号的入库记录");
      return;
    }

    setSelectedSystem(matched.system_name);

    form.setFieldsValue({
      system_name: matched.system_name,
      item_id: matched.item_id,
      serial_no: serial,
      quantity: 1,
    });

    setSerialMatched(true);

    message.success("查询成功，已自动填充系统、物品和数量");
  };

  const handleSubmit = async () => {
    let values: any;

    try {
      values = await form.validateFields();
    } catch {
      handleCancel();
      return;
    }

    const item = items.find((i) => i.id === values.item_id);

    if (!item) {
      handleCancel();
      return;
    }

    const rawSerial = values.serial_no || "";
    const trimmedSerial = rawSerial.trim();
    const isAsset = item.is_asset === "Y";

    if (type === "in" && isAsset && !trimmedSerial) {
      message.error("资产商品必须输入序列号！");
      return;
    }

    const serial = trimmedSerial || "N/A";

    if (type === "in" && serial !== "N/A") {
      const exists = data.some((d) => d.serial_no === serial);

      if (exists) {
        message.error("序列号重复，请重新输入");
        return;
      }
    }

    const submitQuantity = type === "in" && isAsset ? 1 : values.quantity;

    if (type === "out") {
      const latestRecord = data.find((d) => d.item_id === item.id);
      const currentStock = latestRecord ? latestRecord.stock : 0;

      if (submitQuantity > currentStock) {
        message.error("出库数量不能大于当前库存！");
        return;
      }
    }

    try {
      if (type === "in") {
        await request.post("/stock/in", {
          item_id: values.item_id,
          quantity: submitQuantity,
          serial_no: serial,
          it_asset_no: values.it_asset_no || "",
        });

        message.success("入库成功");
      } else {
        await request.post("/stock/out", {
          item_id: values.item_id,
          quantity: submitQuantity,
          serial_no: serial,
          out_location: values.out_location,
        });

        message.success("出库成功");
      }

      setOpen(false);

      loadTransactions();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;

      if (detail) {
        message.error(detail);
      } else {
        message.error(type === "in" ? "入库失败" : "出库失败");
      }
    }
  };

  const handleExportSubmit = async () => {
    let values: any;

    try {
      values = await exportForm.validateFields();
    } catch {
      handleExportCancel();
      return;
    }

    const range = values.date_range;

    if (!range || range.length !== 2) {
      handleExportCancel();
      return;
    }

    const startTime = range[0].toDate().getTime();
    const endTime = range[1].toDate().getTime();

    const filteredData = data.filter((record) => {
      if (!record.time) {
        return false;
      }

      const recordTime = new Date(record.time).getTime();

      return recordTime >= startTime && recordTime <= endTime;
    });

    if (filteredData.length === 0) {
      message.warning("该时间段内没有出入库记录");
      return;
    }

    const exportData = filteredData.map((record) => ({
      分类: record.category || "",
      系统: record.system_name || "",
      物品: record.item_name || "",
      IT资产编号: record.it_asset_no || "",
      序列号: record.serial_no || "",
      数量: record.quantity ?? "",
      库存: record.stock ?? "",
      安全库存: record.safety_stock ?? "",
      需购买: record.need_buy ?? "",
      出库位置: record.out_location || "",
      操作时间: record.time || "",
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "出入库记录");
    XLSX.writeFile(workbook, "出入库记录.xlsx");

    message.success("Excel导出成功");

    handleExportCancel();
  };

  const latestLowStockKeySet = new Set<number>();
  const checkedItemSet = new Set<number>();

  data.forEach((record: any) => {
    if (checkedItemSet.has(record.item_id)) {
      return;
    }

    checkedItemSet.add(record.item_id);

    const stock = Number(record.stock || 0);
    const safetyStock = Number(record.safety_stock || 0);

    if (stock < safetyStock) {
      latestLowStockKeySet.add(record.key);
    }
  });

  const columns = useMemo(
    () => [
      {
        title: "分类",
        dataIndex: "category",
        align: "center" as const,
      },
      {
        title: "系统",
        dataIndex: "system_name",
        align: "center" as const,
      },
      {
        title: "物品",
        dataIndex: "item_name",
        align: "center" as const,
      },
      {
        title: "IT资产编号",
        dataIndex: "it_asset_no",
        align: "center" as const,
      },
      {
        title: "序列号",
        dataIndex: "serial_no",
        align: "center" as const,
      },
      {
        title: "数量",
        dataIndex: "quantity",
        align: "center" as const,
      },
      {
        title: "库存",
        dataIndex: "stock",
        align: "center" as const,
      },
      {
        title: "安全库存",
        dataIndex: "safety_stock",
        align: "center" as const,
      },
      {
        title: "需购买",
        dataIndex: "need_buy",
        align: "center" as const,
      },
      {
        title: "出库位置",
        dataIndex: "out_location",
        align: "center" as const,
      },
      {
        title: "操作时间",
        dataIndex: "time",
        width: 180,
        align: "center" as const,
      },
    ],
    []
  );

  const modalButtonStyle = {
    width: 80,
    height: 32,
    borderRadius: 6,
    borderColor: "#7c3aed",
    background: "#7c3aed",
    color: "#fff",
    fontWeight: 500,
  };

  const uploadButtonStyle = {
    height: 36,
    borderRadius: 6,
    borderColor: "#7c3aed",
    background: "#7c3aed",
    color: "#fff",
    fontWeight: 500,
  };

  return (
    <>
      <style>
        {`
          .low-stock-row td {
            background-color: #fff3b0 !important;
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
          库存操作
        </h3>

        <div>
          <Button
            type="primary"
            onClick={() => handleOpen("in")}
            style={{
              height: 36,
              borderRadius: 6,
              borderColor: "#7c3aed",
              background: "#7c3aed",
              color: "#fff",
              fontWeight: 500,
            }}
          >
            入库
          </Button>

          <Button
            danger
            style={{
              marginLeft: 10,
              height: 36,
              borderRadius: 6,
              borderColor: "#7c3aed",
              background: "#7c3aed",
              color: "#fff",
              fontWeight: 500,
            }}
            onClick={() => handleOpen("out")}
          >
            出库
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
            onClick={handleExportOpen}
          >
            Excel导出
          </Button>
        </div>
      </div>

      <Table
        rowKey="key"
        dataSource={data}
        pagination={{ pageSize: 10 }}
        rowClassName={(record: any) =>
          latestLowStockKeySet.has(record.key) ? "low-stock-row" : ""
        }
        columns={columns}
      />

      <Modal
        title={type === "in" ? "入库" : "出库"}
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
          type === "in" && (
            <Button
              key="upload"
              style={{ ...modalButtonStyle, marginLeft: 8 }}
              onClick={handleUploadOpen}
            >
              批量上传
            </Button>
          ),
        ]}
      >
        <Form form={form}>
          <Form.Item name="system_name" label="系统" rules={[{ required: true }]}>
            <Select
              onChange={handleSystemChange}
              disabled={type === "out" && serialMatched}
            >
              {systemList.map((sys) => (
                <Option key={sys} value={sys}>
                  {sys}
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="item_id" label="物品" rules={[{ required: true }]}>
            <Select
              disabled={type === "out" && serialMatched}
              onChange={handleItemChange}
            >
              {filteredItems.map((i) => (
                <Option key={i.id} value={i.id}>
                  {i.item_name}
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="serial_no" label="序列号">
            {type === "out" ? (
              <Search
                placeholder="输入序列号后点击查询"
                enterButton="查询"
                onSearch={handleSerialSearch}
              />
            ) : (
              <Input placeholder="资产必须填写，非资产可为空" />
            )}
          </Form.Item>

          {type === "in" && (
            <Form.Item name="it_asset_no" label="IT资产编号">
              <Input disabled={!selectedItemIsAsset} />
            </Form.Item>
          )}

          <Form.Item name="quantity" label="数量" rules={[{ required: true }]}>
            <InputNumber
              min={1}
              precision={0}
              style={{ width: "100%" }}
              disabled={
                (type === "in" && selectedItemIsAsset) ||
                (type === "out" && serialMatched)
              }
            />
          </Form.Item>

          {type === "out" && (
            <Form.Item
              name="out_location"
              label="出库位置"
              rules={[{ required: true, message: "请输入出库位置" }]}
            >
              <Input />
            </Form.Item>
          )}
        </Form>
      </Modal>

      <Modal
        title="Excel导出"
        open={exportOpen}
        onOk={handleExportSubmit}
        onCancel={handleExportCancel}
        okText="导出"
        cancelText="取消"
      >
        <Form form={exportForm}>
          <Form.Item
            name="date_range"
            label="日期时间期间"
            rules={[{ required: true, message: "请选择日期时间期间" }]}
          >
            <RangePicker
              showTime
              style={{ width: "100%" }}
              format="YYYY-MM-DD HH:mm:ss"
            />
          </Form.Item>
        </Form>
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
          <Button style={uploadButtonStyle} onClick={handleTemplateDownload}>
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
            <Button style={uploadButtonStyle}>选择文件</Button>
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
          <div>1. 系统、物品、数量列不能为空</div>
          <div>2. 系统、物品必须和商品管理页面登记的数据一致</div>
          <div>3. 系统、物品为资产时，序列号不能为空，数量必须为1</div>
          <div>4. 系统、物品不是资产时，序列号可以为空，上传后自动变为N/A</div>
          <div>5. 不符合条件的数据会自动导出为Excel文件</div>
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