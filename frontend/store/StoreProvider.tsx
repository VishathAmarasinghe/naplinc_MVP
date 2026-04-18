'use client';

/**
 * Redux Store Provider
 * Wraps the app with Redux Provider for state management
 */

import React from 'react';
import { Provider } from 'react-redux';
import { store } from './index';
// Initialize API Service on client-side
import '../services/api/init';

interface StoreProviderProps {
  children: React.ReactNode;
}

export function StoreProvider({ children }: StoreProviderProps) {
  return <Provider store={store}>{children}</Provider>;
}

