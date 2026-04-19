/**
 * User Redux Thunks
 * Async actions for user-related API calls (CRUD operations)
 */

import { createAsyncThunk } from '@reduxjs/toolkit';
import { APIService } from '@/services/api';
import { UserEndpoints } from '@/services/endpoints/user';
import { User, CreateUserPayload, UpdateUserPayload } from './user.types';
import { emitToast } from '@/utils/toastEvents';

/**
 * Fetch all users (READ)
 */
export const fetchUsers = createAsyncThunk(
  'user/fetchUsers',
  async (_, { rejectWithValue }) => {
    try {
      const response = await APIService.getInstance().get<User[]>(
        UserEndpoints.GET_USERS
      );
      return response.data;
    } catch (error: unknown) {
      const message = APIService.getErrorMessage(error);
      emitToast(message, 'error');
      return rejectWithValue(message);
    }
  }
);

/**
 * Fetch user by ID (READ)
 */
export const fetchUserById = createAsyncThunk(
  'user/fetchUserById',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await APIService.getInstance().get<User>(
        UserEndpoints.GET_USER_BY_ID(id)
      );
      return response.data;
    } catch (error: unknown) {
      const message = APIService.getErrorMessage(error);
      emitToast(message, 'error');
      return rejectWithValue(message);
    }
  }
);

/**
 * Create a new user (CREATE)
 */
export const createUser = createAsyncThunk(
  'user/createUser',
  async (payload: CreateUserPayload, { rejectWithValue }) => {
    try {
      const response = await APIService.getInstance().post<User>(
        UserEndpoints.CREATE_USER,
        payload
      );
      emitToast('User created successfully.', 'success');
      return response.data;
    } catch (error: unknown) {
      const message = APIService.getErrorMessage(error);
      emitToast(message, 'error');
      return rejectWithValue(message);
    }
  }
);

/**
 * Update an existing user (UPDATE)
 */
export const updateUser = createAsyncThunk(
  'user/updateUser',
  async (payload: UpdateUserPayload, { rejectWithValue }) => {
    try {
      const { id, ...updateData } = payload;
      const response = await APIService.getInstance().put<User>(
        UserEndpoints.UPDATE_USER(id),
        updateData
      );
      emitToast('User updated successfully.', 'success');
      return response.data;
    } catch (error: unknown) {
      const message = APIService.getErrorMessage(error);
      emitToast(message, 'error');
      return rejectWithValue(message);
    }
  }
);

/**
 * Delete a user (DELETE)
 */
export const deleteUser = createAsyncThunk(
  'user/deleteUser',
  async (id: string, { rejectWithValue }) => {
    try {
      await APIService.getInstance().delete(UserEndpoints.DELETE_USER(id));
      emitToast('User deleted successfully.', 'success');
      return id; // Return the deleted user ID
    } catch (error: unknown) {
      const message = APIService.getErrorMessage(error);
      emitToast(message, 'error');
      return rejectWithValue(message);
    }
  }
);

