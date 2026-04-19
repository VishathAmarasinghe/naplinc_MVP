import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import type { AxiosError } from 'axios';
import authService from '../../../services/authService';
import { workspaceService } from '@/services/workspaceService';
import { APIService } from '@/services/api';
import { emitToast } from '@/utils/toastEvents';

interface AuthState {
  user: any | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
  /** True after getMe or credential login has settled at least once this session */
  authInitialized: boolean;
}

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  loading: false,
  error: null,
  authInitialized: false,
};

// Async Thunks
export const login = createAsyncThunk('auth/login', async (data: any, { rejectWithValue }) => {
  try {
    const response = await authService.login(data);
    let user = response.user;
    const invite =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('invite') : null;
    if (invite) {
      try {
        const accepted = await workspaceService.acceptInvite(invite);
        user = accepted.user;
        emitToast('Workspace invite accepted.', 'success');
      } catch (e: unknown) {
        emitToast(APIService.getErrorMessage(e), 'error');
      }
    }
    emitToast('Signed in successfully.', 'success');
    return user;
  } catch (error: unknown) {
    const message = APIService.getErrorMessage(error);
    emitToast(message, 'error');
    return rejectWithValue(message);
  }
});

export const register = createAsyncThunk('auth/register', async (data: any, { rejectWithValue }) => {
  try {
    const response = await authService.register(data);
    let user = response.user;
    const invite =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('invite') : null;
    if (invite) {
      try {
        const accepted = await workspaceService.acceptInvite(invite);
        user = accepted.user;
        emitToast('Workspace invite accepted.', 'success');
      } catch (e: unknown) {
        emitToast(APIService.getErrorMessage(e), 'error');
      }
    }
    emitToast('Account created successfully.', 'success');
    return user;
  } catch (error: unknown) {
    const message = APIService.getErrorMessage(error);
    emitToast(message, 'error');
    return rejectWithValue(message);
  }
});

export const logout = createAsyncThunk('auth/logout', async (_, { rejectWithValue }) => {
  try {
    await authService.logout();
    return null;
  } catch (error: unknown) {
    const message = APIService.getErrorMessage(error);
    emitToast(message, 'error');
    return rejectWithValue(message);
  }
});

export const getMe = createAsyncThunk('auth/getMe', async (_, { rejectWithValue }) => {
  try {
    const response = await authService.me();
    return response.user;
  } catch (error: unknown) {
    const status = (error as AxiosError).response?.status;
    const message = APIService.getErrorMessage(error);
    if (status !== 401) {
      emitToast(message, 'error');
    }
    return rejectWithValue(message);
  }
});

export const switchWorkspace = createAsyncThunk(
  'auth/switchWorkspace',
  async (workspaceId: string, { rejectWithValue }) => {
    try {
      const { user } = await workspaceService.setActiveWorkspace(workspaceId);
      emitToast('Active workspace updated.', 'success');
      return user;
    } catch (error: unknown) {
      const message = APIService.getErrorMessage(error);
      emitToast(message, 'error');
      return rejectWithValue(message);
    }
  }
);

export const forgotPassword = createAsyncThunk('auth/forgotPassword', async (email: string, { rejectWithValue }) => {
  try {
    const response = await authService.forgotPassword(email);
    emitToast(
      response.message || 'If an account exists for that email, reset instructions were sent.',
      'success'
    );
    return response.message;
  } catch (error: unknown) {
    const message = APIService.getErrorMessage(error);
    emitToast(message, 'error');
    return rejectWithValue(message);
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    setAuthenticated: (state, action: PayloadAction<boolean>) => {
      state.isAuthenticated = action.payload;
    }
  },
  extraReducers: (builder) => {
    builder
      // Login
      .addCase(login.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(login.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
        state.isAuthenticated = true;
        state.authInitialized = true;
      })
      .addCase(login.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Register
      .addCase(register.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(register.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
        state.isAuthenticated = true;
        state.authInitialized = true;
      })
      .addCase(register.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Logout
      .addCase(logout.fulfilled, (state) => {
        state.user = null;
        state.isAuthenticated = false;
      })
      // Get Me
      .addCase(getMe.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getMe.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
        state.isAuthenticated = true;
        state.authInitialized = true;
      })
      .addCase(getMe.rejected, (state, action) => {
        state.loading = false;
        state.user = null;
        state.isAuthenticated = false;
        state.error = (action.payload as string) || null;
        state.authInitialized = true;
      })
      .addCase(switchWorkspace.pending, (state) => {
        state.loading = true;
      })
      .addCase(switchWorkspace.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
      })
      .addCase(switchWorkspace.rejected, (state) => {
        state.loading = false;
      });
  },
});

export const { clearError, setAuthenticated } = authSlice.actions;
export default authSlice.reducer;
