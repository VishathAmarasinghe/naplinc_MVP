/**
 * User Redux Thunks
 * Async actions for user-related API calls (CRUD operations)
 */

import { createAsyncThunk } from '@reduxjs/toolkit';
import { APIService } from '@/services/api';
import { UserEndpoints } from '@/services/endpoints/user';
import { User, CreateUserPayload, UpdateUserPayload } from './user.types';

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
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || error.message || 'Failed to fetch users'
      );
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
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || error.message || 'Failed to fetch user'
      );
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
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || error.message || 'Failed to create user'
      );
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
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || error.message || 'Failed to update user'
      );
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
      return id; // Return the deleted user ID
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || error.message || 'Failed to delete user'
      );
    }
  }
);

