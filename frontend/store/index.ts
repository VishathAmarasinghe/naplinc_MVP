/**
 * Redux Store Configuration
 * Central store setup using Redux Toolkit
 */

import { configureStore } from '@reduxjs/toolkit';
import userReducer from './slices/user/userSlice';

export const store = configureStore({
  reducer: {
    user: userReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // Ignore these action types
        ignoredActions: [],
      },
    }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

