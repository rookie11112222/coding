import React, { useState } from "react";
import { Input, Button, message } from "antd";
import request from "../api/request";
import { authStore } from "../store/auth";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const login = async () => {
    try {
      const res = await request.post("/auth/login", {
        username,
        password,
      });

      authStore.setToken(res.data.token);

      // ✅ 保存当前登录账号
      localStorage.setItem("username", res.data.username || username);

      authStore.setPermissions([
        "item:add",
        "stock:in",
        "stock:out",
        "report:view",
        "log:view",
      ]);

      message.success("登录成功");

      window.location.href = "/";
    } catch (err) {
      message.error("登录失败");
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at top, #f5f5f5 0%, #ffffff 35%, #fafafa 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        color: "#000",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 380,
          background: "rgba(255, 255, 255, 0.85)",
          border: "1px solid #eaeaea",
          borderRadius: 16,
          padding: "36px 32px",
          boxShadow:
            "0 20px 60px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04)",
          backdropFilter: "blur(12px)",
        }}
      >
        <div style={{ marginBottom: 28, textAlign: "center" }}>
          <div
            style={{
              width: 80,
              height: 40,
              borderRadius: 10,
              background: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 18px",
              fontWeight: 700,
              fontSize: 18,
              letterSpacing: "-0.04em",
            }}
          >
            LG CNS
          </div>

          <h3
            style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: "-0.04em",
              color: "#000",
            }}
          >
            库存管理
          </h3>

          <p
            style={{
              margin: "10px 0 0",
              fontSize: 14,
              color: "#666",
              lineHeight: 1.6,
            }}
          >
            Well Come Home
          </p>
        </div>

        <Input
          placeholder="用户名"
          value={username}
          onChange={(e: any) => setUsername(e.target.value)}
          size="large"
          style={{
            marginBottom: 12,
            height: 44,
            borderRadius: 8,
            borderColor: "#e5e5e5",
            fontSize: 14,
          }}
        />

        <Input.Password
          placeholder="密码"
          value={password}
          onChange={(e: any) => setPassword(e.target.value)}
          onPressEnter={login}
          size="large"
          style={{
            marginBottom: 16,
            height: 44,
            borderRadius: 8,
            borderColor: "#e5e5e5",
            fontSize: 14,
          }}
        />

        <Button
          type="primary"
          onClick={login}
          block
          size="large"
          style={{
            height: 44,
            borderRadius: 8,
            background: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
            borderColor: "#7c3aed",
            fontWeight: 500,
            boxShadow: "none",
          }}
        >
          登录
        </Button>

        <div
          style={{
            marginTop: 20,
            paddingTop: 20,
            borderTop: "1px solid #eee",
            textAlign: "center",
            fontSize: 12,
            color: "#999",
          }}
        >
          Since 2026 · Inventory System
        </div>
      </div>
    </div>
  );
}