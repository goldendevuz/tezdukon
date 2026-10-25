import { api } from "./axios";

export interface LoginCredentials {
  phone: string;
  password: string;
}

export interface AuthUser {
  id: number;
  phone: string;
  full_name: string;
  role: string;
  branch_id: number | null;
  organization_id?: number | null;
  is_platform_admin?: boolean;
  avatar: string | null;
}

export interface LoginResponse {
  access: string;
  refresh: string;
  user: AuthUser;
}

export const authApi = {
  login: (credentials: LoginCredentials) =>
    api.post<LoginResponse>("/auth/login/", credentials).then((r) => r.data),

  me: () => api.get<AuthUser>("/auth/me/").then((r) => r.data),

  logout: (refreshToken: string) =>
    api.post("/auth/logout/", { refresh: refreshToken }),
};
