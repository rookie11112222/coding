import { authStore } from "../store/auth";

export function hasPermission(code: string): boolean {
  const perms = authStore.getPermissions();  // ✅ 正确获取权限
  return perms.includes(code);
}