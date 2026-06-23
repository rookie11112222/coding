import { useEffect, useState } from "react";
import { Layout, Menu } from "antd";
import { Link, Outlet } from "react-router-dom";
import { hasPermission } from "../utils/permission";
import { authStore } from "../store/auth";
import request from "../api/request";

const { Header, Sider, Content } = Layout;

export default function MainLayout() {
  const [currentRole, setCurrentRole] = useState<string>("");

  const currentUsername = localStorage.getItem("username") || "";

  useEffect(() => {
    loadCurrentUserRole();
  }, []);

  const loadCurrentUserRole = async () => {
    try {
      const res = await request.get("/admin/users");

      const currentUser = res.data.find(
        (item: any) => item.username === currentUsername
      );

      if (currentUser) {
        setCurrentRole(currentUser.role);
      }
    } catch {
      setCurrentRole("");
    }
  };

  const logout = () => {
    authStore.logout();
    window.location.href = "/login";
  };

  const isSuperAdmin = currentRole === "super_admin";
  const isAdmin = currentRole === "admin";
  const isUser = currentRole === "user";

  return (
    <>
      <style>
        {`
          .ant-menu-light .ant-menu-item {
            transition: background-color 0.05s ease, color 0.05s ease !important;
          }

          .ant-menu-light .ant-menu-item::after {
            transition: none !important;
          }

          .ant-menu-light .ant-menu-item:hover {
            transition: background-color 0.05s ease, color 0.05s ease !important;
          }

          .ant-menu-light .ant-menu-item-selected {
            transition: background-color 0.05s ease, color 0.05s ease !important;
          }
        `}
      </style>

      <Layout
        style={{
          minHeight: "100vh",
          background:
            "radial-gradient(circle at top, #f5f5f5 0%, #ffffff 35%, #fafafa 100%)",
        }}
      >
        <Sider
          width={240}
          style={{
            background: "#fff",
            borderRight: "1px solid #eaeaea",
            boxShadow: "1px 0 0 rgba(0, 0, 0, 0.02)",
          }}
        >
          <div
            style={{
              height: 64,
              display: "flex",
              alignItems: "center",
              padding: "0 20px",
              borderBottom: "1px solid #eaeaea",
            }}
          >
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: "#7c3aed",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: 15,
                marginRight: 10,
              }}
            >
              库
            </div>

            <div>
              <div
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: "#000",
                  letterSpacing: "-0.03em",
                }}
              >
                库存管理
              </div>
            </div>
          </div>

          <Menu
            mode="inline"
            style={{
              borderRight: "none",
              padding: "12px 8px",
              background: "#fff",
            }}
            items={[
              ...(hasPermission("report:view")
                ? [
                    {
                      key: "1",
                      label: <Link to="/report">库存现况</Link>,
                    },
                  ]
                : []),

              ...(!isUser && hasPermission("item:add")
                ? [
                    {
                      key: "2",
                      label: <Link to="/item">商品管理</Link>,
                    },
                  ]
                : []),

              ...(hasPermission("stock:in")
                ? [
                    {
                      key: "3",
                      label: <Link to="/stock">入库出库</Link>,
                    },
                  ]
                : []),

              // ✅ 新增：资产盘点，仅超级管理员和管理员可见
              ...(isSuperAdmin || isAdmin
                ? [
                    {
                      key: "7",
                      label: <Link to="/inventory-check">资产盘点</Link>,
                    },
                  ]
                : []),

              ...(!isUser && hasPermission("log:view")
                ? [
                    {
                      key: "4",
                      label: <Link to="/log">操作日志</Link>,
                    },
                  ]
                : []),

              ...(isSuperAdmin
                ? [
                    {
                      key: "5",
                      label: (
                        <Link to="/account-permission">账号权限</Link>
                      ),
                    },
                  ]
                : []),

              {
                key: "6",
                label: "退出登录",
                onClick: logout,
              },
            ]}
          />
        </Sider>

        <Layout
          style={{
            background: "transparent",
          }}
        >
          <Header
            style={{
              height: 64,
              padding: "0 28px",
              background: "rgba(255, 255, 255, 0.85)",
              borderBottom: "1px solid #eaeaea",
              backdropFilter: "blur(12px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              color: "#000",
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  letterSpacing: "-0.03em",
                }}
              >
                后台系统
              </div>
            </div>

            <div
              style={{
                width: 200,
                height: 32,
                borderRadius: 8,
                background: "#7c3aed",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: 15,
                marginRight: 10,
              }}
            >
              {currentUsername || "当前用户"}
              {currentRole && (
                <span
                  style={{
                    marginLeft: 8,
                    color: "#fff",
                  }}
                >
                  · {currentRole}
                </span>
              )}
            </div>
          </Header>

          <Content
            style={{
              padding: 28,
              background: "transparent",
            }}
          >
            <div
              style={{
                minHeight: "calc(100vh - 120px)",
                background: "rgba(255, 255, 255, 0.9)",
                border: "1px solid #eaeaea",
                borderRadius: 16,
                padding: 24,
                boxShadow:
                  "0 20px 60px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.03)",
                backdropFilter: "blur(12px)",
              }}
            >
              <Outlet />
            </div>
          </Content>
        </Layout>
      </Layout>
    </>
  );
}
