/**
 * User Slice Types
 * TypeScript types for user state and actions
 */

export interface User {
  id: string;
  name: string;
  email: string;
  role?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateUserPayload {
  name: string;
  email: string;
  role?: string;
}

export interface UpdateUserPayload {
  id: string;
  name?: string;
  email?: string;
  role?: string;
}

export interface UserState {
  users: User[];
  currentUser: User | null;
  loading: boolean;
  error: string | null;
  lastFetch: number | null;
}

