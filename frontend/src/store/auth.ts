export const authStore = {
  getToken: () => localStorage.getItem("token"),

  setToken: (token: string) => {
    localStorage.setItem("token", token);
  },

  getPermissions: (): string[] => {
    const p = localStorage.getItem("permissions");
    return p ? JSON.parse(p) : [];
  },

  setPermissions: (permissions: string[]) => {
    localStorage.setItem("permissions", JSON.stringify(permissions));
  },

  logout: () => {
    localStorage.clear();
  }
};