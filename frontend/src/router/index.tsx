import React from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";

import Login from "../pages/Login";
import MainLayout from "../layout/MainLayout";
import Item from "../pages/Item";
import Stock from "../pages/Stock";
import Report from "../pages/Report";
import Log from "../pages/Log";
import AccountPermission from "../pages/AccountPermission";
import InventoryCheck from "../pages/InventoryCheck";

import { authStore } from "../store/auth";
import { hasPermission } from "../utils/permission";


// ✅ 登录拦截
function requireAuth(element: React.ReactElement) {
  const token = authStore.getToken();
  return token ? element : <Navigate to="/login" replace />;
}


// ✅ 权限拦截
function requirePermission(element: React.ReactElement, code: string) {
  return hasPermission(code)
    ? element
    : <Navigate to="/item" replace />;
}


const router = createBrowserRouter([
  {
    path: "/login",
    element: <Login />,
  },

  {
    path: "/",
    element: requireAuth(<MainLayout />),
    children: [
      {
        index: true,
        element: <Navigate to="/report" />,
      },
      {
        path: "/report",
        element: requirePermission(<Report />, "report:view"),
      },
      {
        path: "/item",
        element: requirePermission(<Item />, "item:add"),
      },
      {
        path: "/stock",
        element: requirePermission(<Stock />, "stock:in"),
      },

      // ✅ 新增：资产盘点页面
      {
        path: "/inventory-check",
        element: <InventoryCheck />,
      },

      {
        path: "/log",
        element: requirePermission(<Log />, "log:view"),
      },

      // ✅ 账号权限页面
      {
        path: "/account-permission",
        element: <AccountPermission />,
      },

      {
        path: "*",
        element: <Navigate to="/report" />,
      },
    ],
  },
]);

export default router;