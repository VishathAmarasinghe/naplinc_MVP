/**
 * API Service - Centralized HTTP client using Axios
 * Handles all API communication with interceptors for auth, errors, etc.
 *
 * Error messages are normalized for user-facing toasts (see APIService.getErrorMessage).
 */

import axios, {
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  AxiosError,
  InternalAxiosRequestConfig,
} from 'axios';

type BackendErrorEnvelope = {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
};

type NaplincErrorBody =
  | { error?: string; message?: string }
  | BackendErrorEnvelope;

const DEFAULT_ERROR_MESSAGE = 'Something went wrong. Please try again.';

function getErrorMessageInternal(error: AxiosError<NaplincErrorBody>): string {
  if (!error) return DEFAULT_ERROR_MESSAGE;

  const data = error.response?.data;

  if (data && typeof data === 'object' && 'error' in data && data.error && typeof data.error === 'object') {
    const msg = (data as BackendErrorEnvelope).error?.message;
    if (msg && typeof msg === 'string') return msg;
  }

  if (data && typeof data === 'object') {
    const d = data as { message?: unknown; error?: string };
    const rawMessage = d.message;
    if (Array.isArray(rawMessage) && rawMessage.length > 0 && typeof rawMessage[0] === 'string') {
      return rawMessage[0];
    }
    if (typeof rawMessage === 'string') return rawMessage;
    if (d.error && typeof d.error === 'string') return d.error;
  }

  if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout')) {
    return 'Request timed out. Please try again.';
  }
  if (error.code === 'ERR_NETWORK' || !error.response) {
    return 'Network error. Please check your connection and try again.';
  }

  const status = error.response?.status;
  if (status === 403) return 'You do not have permission to perform this action.';
  if (status === 404) return 'The requested resource was not found.';
  if (status && status >= 500) return 'Server error. Please try again later.';
  if (error.message) return error.message;

  return DEFAULT_ERROR_MESSAGE;
}

export class APIService {
  private static instance: AxiosInstance;

  /**
   * Normalize API / network errors for display in toasts or alerts.
   */
  public static getErrorMessage(error: unknown): string {
    return getErrorMessageInternal(error as AxiosError<NaplincErrorBody>);
  }

  /**
   * Initialize the API service with base URL and configuration
   * @param baseURL - Base URL for all API requests
   */
  static initialize(baseURL: string) {
    if (!APIService.instance) {
      APIService.instance = axios.create({
        baseURL,
        timeout: 10000, // 10 seconds default timeout
        headers: {
          'Content-Type': 'application/json',
        },
      });

      // Request interceptor - Add auth token, modify requests
      APIService.instance.interceptors.request.use(
        (config: InternalAxiosRequestConfig) => {
          const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
          if (token) {
            config.headers.set('Authorization', `Bearer ${token}`);
          }
          return config;
        },
        (error: AxiosError) => {
          return Promise.reject(error);
        }
      );

      // Response interceptor - Handle errors globally
      APIService.instance.interceptors.response.use(
        (response: AxiosResponse) => {
          return response;
        },
        (error: AxiosError) => {
          if (error.response?.status === 401) {
            if (typeof window !== 'undefined') {
              localStorage.removeItem('token');
              window.location.href = '/signin';
            }
          }

          return Promise.reject(error);
        }
      );
    }
  }

  /**
   * Get the singleton Axios instance
   * @returns AxiosInstance
   */
  public static getInstance(): AxiosInstance {
    if (!APIService.instance) {
      throw new Error('APIService not initialized. Call APIService.initialize(baseURL) first.');
    }
    return APIService.instance;
  }

  /**
   * Helper method to create requests with custom timeout
   * @param timeout - Custom timeout in milliseconds
   */
  public static createRequestWithTimeout(timeout: number = 10000) {
    const instance = APIService.getInstance();
    return {
      get: (url: string, config?: AxiosRequestConfig) =>
        instance.get(url, { ...config, timeout }),
      post: (url: string, data?: any, config?: AxiosRequestConfig) =>
        instance.post(url, data, { ...config, timeout }),
      put: (url: string, data?: any, config?: AxiosRequestConfig) =>
        instance.put(url, data, { ...config, timeout }),
      patch: (url: string, data?: any, config?: AxiosRequestConfig) =>
        instance.patch(url, data, { ...config, timeout }),
      delete: (url: string, config?: AxiosRequestConfig) =>
        instance.delete(url, { ...config, timeout }),
    };
  }
}
