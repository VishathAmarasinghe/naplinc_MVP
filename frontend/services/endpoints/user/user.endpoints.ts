/**
 * User API Endpoints
 * Centralized endpoint definitions for user-related API calls
 */

export const UserEndpoints = {
  // Get all users
  GET_USERS: '/users',
  
  // Get user by ID
  GET_USER_BY_ID: (id: string) => `/users/${id}`,
  
  // Create new user
  CREATE_USER: '/users',
  
  // Update user
  UPDATE_USER: (id: string) => `/users/${id}`,
  
  // Delete user
  DELETE_USER: (id: string) => `/users/${id}`,
} as const;

