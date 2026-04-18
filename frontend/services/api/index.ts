/**
 * API Service - Centralized HTTP client using Axios
 * Handles all API communication with interceptors for auth, errors, etc.
 */

import axios, {
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  AxiosError,
  InternalAxiosRequestConfig,
} from 'axios';

export class APIService {
  private static instance: AxiosInstance;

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
          // Handle 401 Unauthorized - redirect to login
          if (error.response?.status === 401) {
            if (typeof window !== 'undefined') {
              localStorage.removeItem('token');
              // You can dispatch a logout action here if needed
              window.location.href = '/signin';
            }
          }

          // Handle other errors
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

