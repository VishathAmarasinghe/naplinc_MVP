/**
 * User Redux Selectors
 * Reusable selectors for accessing user state
 */

import { RootState } from '@/store';
import { UserState } from './user.types';

// Select entire user state
export const selectUserState = (state: RootState): UserState => state.user;

// Select all users
export const selectUsers = (state: RootState): UserState['users'] => state.user.users;

// Select current user
export const selectCurrentUser = (state: RootState): UserState['currentUser'] =>
  state.user.currentUser;

// Select loading state
export const selectUserLoading = (state: RootState): boolean => state.user.loading;

// Select error state
export const selectUserError = (state: RootState): string | null => state.user.error;

// Select user by ID
export const selectUserById = (id: string) => (state: RootState) =>
  state.user.users.find((user) => user.id === id);

// Select last fetch timestamp
export const selectLastFetch = (state: RootState): number | null => state.user.lastFetch;

