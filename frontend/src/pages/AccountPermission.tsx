import { useEffect, useState, useMemo, useCallback } from "react";
import { Button, Modal, Form, Input, Select, message, Table } from "antd";
import request from "../api/request";

const { Option } = Select;

export default function AccountPermission() {
  const [open, setOpen] = useState(false);

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentAccount, setCurrentAccount] = useState<any>(null);

  const [accounts, setAccounts] = useState<any[]>([]);

  const [form] = Form.useForm();
  const [passwordForm] = Form.useForm();

  const currentUsername = localStorage.getItem("username") || "";

  const currentLoginAccount = accounts.find(
    (item: any) => item.username === currentUsername
  );

  const isSuperAdmin = currentLoginAccount?.role === "super_admin";

  const loadAccounts = useCallback(async () => {
    try {
      const res = await request.get("/admin/users");
      setAccounts(res.data);
    } catch {
      message.error("账号列表加载失败，请确认后端服务是否正常启动");
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const handleCreateAccount = useCallback(() => {
    setOpen(true);

    setTimeout(() => {
      form.resetFields();
    }, 0);
  }, [form]);

  const handleCancel = useCallback(() => {
    setOpen(false);
  }, []);

  const handleSubmit = useCallback(async () => {
    let values: any;

    try {
      values = await form.validateFields();
    } catch {
      handleCancel();
      return;
    }

    try {
      await request.post("/admin/users", values);

      message.success("账号创建成功");

      setOpen(false);
      loadAccounts();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      message.error(detail || "账号创建失败");
    }
  }, [form, handleCancel, loadAccounts]);

  const canChangePassword = useCallback(
    (record: any) => {
      if (isSuperAdmin) {
        return true;
      }

      return record.username === currentUsername;
    },
    [isSuperAdmin, currentUsername]
  );

  const handleChangePassword = useCallback(
    (record: any) => {
      if (!canChangePassword(record)) {
        return;
      }

      setCurrentAccount(record);
      setPasswordOpen(true);

      setTimeout(() => {
        passwordForm.resetFields();
      }, 0);
    },
    [canChangePassword, passwordForm]
  );

  const handlePasswordCancel = useCallback(() => {
    setPasswordOpen(false);
    setCurrentAccount(null);
  }, []);

  const handlePasswordSubmit = useCallback(async () => {
    let values: any;

    try {
      values = await passwordForm.validateFields();
    } catch {
      handlePasswordCancel();
      return;
    }

    if (values.new_password !== values.confirm_password) {
      message.error("两次输入的密码不一致");
      return;
    }

    try {
      await request.put(`/admin/users/${currentAccount.id}/password`, {
        password: values.new_password,
      });

      message.success("密码修改成功");

      handlePasswordCancel();
      loadAccounts();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      message.error(detail || "密码修改失败");
    }
  }, [passwordForm, handlePasswordCancel, currentAccount, loadAccounts]);

  // ✅ 创建账号弹窗按钮样式：确认 / 取消大小一致
  const modalButtonStyle = {
    width: 80,
    height: 32,
    borderRadius: 6,
    borderColor: "#7c3aed",
    background: "#7c3aed",
    color: "#fff",
    fontWeight: 500,
  };

  const columns = useMemo(
    () => [
      {
        title: "姓名",
        dataIndex: "name",
        align: "center" as const,
      },
      {
        title: "账号",
        dataIndex: "username",
        align: "center" as const,
      },
      {
        title: "角色",
        dataIndex: "role",
        align: "center" as const,
        render: (value: string) => {
          if (value === "super_admin") {
            return "超级管理员";
          }

          if (value === "admin") {
            return "管理员";
          }

          if (value === "user") {
            return "普通用户";
          }

          return value;
        },
      },
      {
        title: "操作",
        align: "center" as const,
        render: (_: any, record: any) => (
          <Button
            type="link"
            disabled={!canChangePassword(record)}
            onClick={() => handleChangePassword(record)}
          >
            修改密码
          </Button>
        ),
      },
    ],
    [canChangePassword, handleChangePassword]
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
          账号权限
        </h3>

        <Button
          type="primary"
          onClick={handleCreateAccount}
          style={{
            height: 36,
            borderRadius: 6,
            borderColor: "#7c3aed",
            background: "#7c3aed",
            color: "#fff",
            fontWeight: 500,
          }}
        >
          创建账号
        </Button>
      </div>

      <Table
        rowKey="id"
        dataSource={accounts}
        style={{ marginTop: 10 }}
        columns={columns}
      />

      <Modal
        title="创建账号"
        open={open}
        onCancel={handleCancel}
        forceRender
        transitionName=""
        maskTransitionName=""
        footer={[
          <Button
            key="confirm"
            style={modalButtonStyle}
            onClick={handleSubmit}
          >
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
            name="username"
            label="账号"
            rules={[
              { required: true, message: "请输入账号" },
              {
                validator: (_, value) => {
                  if (!value) return Promise.resolve();

                  if (/[\u4e00-\u9fa5]/.test(value)) {
                    return Promise.reject("账号不能包含中文");
                  }

                  if (!/^[A-Za-z0-9]/.test(value)) {
                    return Promise.reject("账号不能以特殊符号开头");
                  }

                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="name"
            label="姓名"
            rules={[{ required: true, message: "请输入姓名" }]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="role"
            label="角色"
            rules={[{ required: true, message: "请选择角色" }]}
          >
            <Select>
              <Option value="admin">管理员</Option>
              <Option value="user">普通用户</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="password"
            label="密码"
            rules={[
              { required: true, message: "请输入密码" },
              {
                validator: (_, value) => {
                  if (!value) return Promise.resolve();

                  if (value.length < 8) {
                    return Promise.reject("密码长度必须为8位以上");
                  }

                  if (!/[A-Z]/.test(value)) {
                    return Promise.reject("密码必须包含大写字母");
                  }

                  if (!/[a-z]/.test(value)) {
                    return Promise.reject("密码必须包含小写字母");
                  }

                  if (!/[0-9]/.test(value)) {
                    return Promise.reject("密码必须包含数字");
                  }

                  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(value)) {
                    return Promise.reject("密码必须包含特殊符号");
                  }

                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input.Password />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`修改密码：${currentAccount?.username || ""}`}
        open={passwordOpen}
        onOk={handlePasswordSubmit}
        onCancel={handlePasswordCancel}
        forceRender
        transitionName=""
        maskTransitionName=""
        okButtonProps={{
          style: {
            borderColor: "#7c3aed",
            background: "#7c3aed",
            color: "#fff",
            borderRadius: 6,
          },
        }}
        cancelButtonProps={{
          style: {
            borderColor: "#7c3aed",
            background: "#7c3aed",
            color: "#fff",
            borderRadius: 6,
          },
        }}
      >
        <Form form={passwordForm}>
          <Form.Item
            name="new_password"
            label="新密码"
            rules={[
              { required: true, message: "请输入新密码" },
              {
                validator: (_, value) => {
                  if (!value) return Promise.resolve();

                  if (value.length < 8) {
                    return Promise.reject("密码长度必须为8位以上");
                  }

                  if (!/[A-Z]/.test(value)) {
                    return Promise.reject("密码必须包含大写字母");
                  }

                  if (!/[a-z]/.test(value)) {
                    return Promise.reject("密码必须包含小写字母");
                  }

                  if (!/[0-9]/.test(value)) {
                    return Promise.reject("密码必须包含数字");
                  }

                  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(value)) {
                    return Promise.reject("密码必须包含特殊符号");
                  }

                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input.Password />
          </Form.Item>

          <Form.Item
            name="confirm_password"
            label="确认密码"
            rules={[{ required: true, message: "请再次输入密码" }]}
          >
            <Input.Password />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}