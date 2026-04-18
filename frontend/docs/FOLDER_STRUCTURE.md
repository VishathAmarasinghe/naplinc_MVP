# Project Folder Structure

This document outlines the recommended folder structure for the Next.js Dashboard Template with Redux state management, following best practices for scalability, maintainability, and developer experience.

## Overview

The structure follows these key principles:
- **Domain-Driven Organization**: Group by business domains/features, not technical roles
- **Locality of Behavior (LoB)**: Keep related code close together
- **Absolute Paths**: Use `@/` aliases for cleaner imports
- **Common Module**: Shared utilities, components, and hooks
- **Separation of Concerns**: Business logic separated from UI components
- **Redux Toolkit**: Modern Redux with slices and async thunks

## Complete Folder Structure

```
next_project_template/
│
├── app/                          # Next.js App Router pages
│   ├── (auth)/                   # Auth route group
│   │   ├── login/
│   │   │   └── page.tsx
│   │   └── layout.tsx
│   │
│   ├── (dashboard)/              # Dashboard route group (protected)
│   │   ├── app/
│   │   │   ├── page.tsx
│   │   │   └── components/       # Page-specific components
│   │   │       ├── AppDashboard.tsx
│   │   │       └── AppStats.tsx
│   │   │
│   │   ├── user/
│   │   │   ├── page.tsx
│   │   │   ├── profile/
│   │   │   │   ├── page.tsx
│   │   │   │   └── components/
│   │   │   │       └── ProfileForm.tsx
│   │   │   ├── list/
│   │   │   │   ├── page.tsx
│   │   │   │   └── components/
│   │   │   │       └── UserList.tsx
│   │   │   └── hooks/            # Page-specific hooks
│   │   │       └── useUserList.ts
│   │   │
│   │   ├── product/
│   │   │   ├── page.tsx
│   │   │   ├── list/
│   │   │   │   ├── page.tsx
│   │   │   │   └── components/
│   │   │   │       └── ProductList.tsx
│   │   │   └── hooks/
│   │   │       └── useProductList.ts
│   │   │
│   │   └── layout.tsx            # Dashboard layout wrapper
│   │
│   ├── layout.tsx                # Root layout
│   ├── page.tsx                   # Home page
│   ├── loading.tsx               # Global loading UI
│   ├── error.tsx                  # Global error UI
│   └── not-found.tsx              # 404 page
│
├── common/                        # Shared/common module
│   ├── components/                # Reusable UI components
│   │   ├── ui/                    # Base UI components (wrapped MUI)
│   │   │   ├── Button/
│   │   │   │   ├── index.ts
│   │   │   │   ├── Button.tsx
│   │   │   │   ├── Button.types.ts
│   │   │   │   └── Button.test.tsx
│   │   │   ├── Input/
│   │   │   │   ├── index.ts
│   │   │   │   └── Input.tsx
│   │   │   ├── Dialog/
│   │   │   │   ├── index.ts
│   │   │   │   └── Dialog.tsx
│   │   │   └── index.ts           # Export all UI components
│   │   │
│   │   ├── forms/                 # Form components
│   │   │   ├── FormField/
│   │   │   │   ├── index.ts
│   │   │   │   └── FormField.tsx
│   │   │   └── FormContainer/
│   │   │       ├── index.ts
│   │   │       └── FormContainer.tsx
│   │   │
│   │   ├── dialogs/               # Dialog components
│   │   │   ├── ConfirmDialog/
│   │   │   │   ├── index.ts
│   │   │   │   └── ConfirmDialog.tsx
│   │   │   └── index.ts
│   │   │
│   │   └── index.ts               # Export all common components
│   │
│   ├── hooks/                     # Shared custom hooks
│   │   ├── useDialog.ts
│   │   ├── useForm.ts
│   │   ├── useDebounce.ts
│   │   ├── useLocalStorage.ts
│   │   └── index.ts
│   │
│   ├── utils/                     # Pure utility functions
│   │   ├── date.ts                # Date formatting/parsing
│   │   ├── format.ts              # Data formatting
│   │   ├── validation.ts          # Validation helpers
│   │   ├── constants.ts           # Shared constants
│   │   └── index.ts
│   │
│   └── types/                     # Shared TypeScript types
│       ├── api.types.ts
│       ├── common.types.ts
│       └── index.ts
│
├── components/                     # Feature-specific components
│   ├── layout/                    # Layout components
│   │   ├── Sidebar/
│   │   │   ├── index.ts
│   │   │   ├── Sidebar.tsx
│   │   │   ├── types.ts
│   │   │   └── sampleData.tsx
│   │   │
│   │   ├── Topbar/
│   │   │   ├── index.ts
│   │   │   ├── Topbar.tsx
│   │   │   └── types.ts
│   │   │
│   │   ├── ContentHeader/
│   │   │   ├── index.ts
│   │   │   ├── ContentHeader.tsx
│   │   │   ├── Breadcrumb.tsx
│   │   │   ├── types.ts
│   │   │   └── utils.ts
│   │   │
│   │   └── LayoutWrapper/
│   │       ├── index.ts
│   │       └── LayoutWrapper.tsx
│   │
│   └── ThemeProvider/
│       ├── index.ts
│       └── ThemeProvider.tsx
│
├── store/                         # Redux store configuration
│   ├── index.ts                   # Store setup & exports
│   ├── hooks.ts                   # Typed Redux hooks
│   └── rootReducer.ts             # Root reducer
│
├── store/slices/                  # Redux slices (domain-based)
│   ├── auth/
│   │   ├── index.ts
│   │   ├── authSlice.ts           # Auth state & sync actions
│   │   ├── authThunks.ts          # Async actions (API calls)
│   │   ├── authSelectors.ts       # Selectors
│   │   └── auth.types.ts          # Auth types
│   │
│   ├── user/
│   │   ├── index.ts
│   │   ├── userSlice.ts
│   │   ├── userThunks.ts          # User API calls
│   │   ├── userSelectors.ts
│   │   └── user.types.ts
│   │
│   ├── product/
│   │   ├── index.ts
│   │   ├── productSlice.ts
│   │   ├── productThunks.ts       # Product API calls
│   │   ├── productSelectors.ts
│   │   └── product.types.ts
│   │
│   ├── common/                    # Common UI state (dialogs, notifications)
│   │   ├── index.ts
│   │   ├── commonSlice.ts
│   │   └── common.types.ts
│   │
│   └── api/                       # API base slice (RTK Query alternative)
│       ├── index.ts
│       └── apiSlice.ts
│
├── services/                      # API service layer
│   ├── api/                       # API client configuration
│   │   ├── index.ts               # APIService class
│   │   ├── interceptors.ts        # Request/response interceptors
│   │   └── types.ts
│   │
│   ├── endpoints/                 # API endpoints (organized by domain)
│   │   ├── auth/
│   │   │   ├── index.ts
│   │   │   └── auth.endpoints.ts  # Auth API endpoints
│   │   │
│   │   ├── user/
│   │   │   ├── index.ts
│   │   │   └── user.endpoints.ts  # User API endpoints
│   │   │
│   │   ├── product/
│   │   │   ├── index.ts
│   │   │   └── product.endpoints.ts
│   │   │
│   │   └── index.ts
│   │
│   └── types/                     # API request/response types
│       ├── auth.types.ts
│       ├── user.types.ts
│       └── index.ts
│
├── constants/                     # Application constants
│   ├── layout.ts                  # Layout dimensions
│   ├── routes.ts                  # Route paths
│   ├── api.ts                     # API URLs & config
│   └── index.ts
│
├── utils/                         # Project utilities
│   ├── routing.ts                 # Routing utilities
│   ├── validation.ts              # Validation utilities
│   └── index.ts
│
├── types/                         # Global TypeScript types
│   ├── global.d.ts
│   └── index.ts
│
├── config/                        # Configuration files
│   ├── env.ts                     # Environment variables
│   └── api.config.ts              # API configuration
│
├── docs/                          # Documentation
│   ├── ROUTING_GUIDE.md
│   ├── FOLDER_STRUCTURE.md
│   └── REDUX_GUIDE.md
│
├── public/                        # Static assets
│   ├── images/
│   └── icons/
│
├── theme.ts                       # MUI theme configuration
├── tsconfig.json                  # TypeScript config
├── next.config.ts                 # Next.js config
└── package.json
```

## Key Principles Explained

### 1. Domain-Driven Organization

**Pages organized by feature/domain:**
```
app/(dashboard)/user/
├── page.tsx              # User main page
├── profile/
│   └── page.tsx          # User profile page
└── list/
    └── page.tsx          # User list page
```

**Benefits:**
- Easy to find all code related to a feature
- Clear ownership and boundaries
- Scales well as features grow

### 2. Locality of Behavior (LoB)

**Page-specific code stays with the page:**
```
app/(dashboard)/user/list/
├── page.tsx              # Page component
├── components/           # Components only used here
│   └── UserList.tsx
└── hooks/                # Hooks only used here
    └── useUserList.ts
```

**Benefits:**
- All related code in one place
- Easy to understand feature context
- Reduces cognitive load

### 3. Common Module Structure

**Shared code in `common/`:**
```
common/
├── components/           # Reusable UI components
├── hooks/               # Shared hooks
├── utils/               # Pure utility functions
└── types/               # Shared types
```

**Benefits:**
- Single source of truth for shared code
- Easy to find reusable components
- Clear separation of shared vs. feature-specific

### 4. Redux Store Organization

**Slices organized by domain:**
```
store/slices/
├── auth/
│   ├── authSlice.ts      # State & sync actions
│   ├── authThunks.ts     # Async actions (API calls)
│   ├── authSelectors.ts  # Selectors
│   └── auth.types.ts     # Types
```

**Benefits:**
- Clear separation of concerns
- Easy to find domain-specific Redux code
- Scalable as features grow

### 5. API Service Layer

**Centralized API management:**
```
services/
├── api/                  # API client (axios wrapper)
├── endpoints/            # Endpoint definitions by domain
└── types/                # API types
```

**Benefits:**
- Single place for API configuration
- Easy to update API client
- Type-safe API calls

## Import Path Aliases

Configure in `tsconfig.json`:

```json
{
  "compilerOptions": {
    "paths": {
      "@/*": ["./*"],
      "@/common/*": ["./common/*"],
      "@/components/*": ["./components/*"],
      "@/store/*": ["./store/*"],
      "@/services/*": ["./services/*"],
      "@/utils/*": ["./utils/*"],
      "@/constants/*": ["./constants/*"],
      "@/types/*": ["./types/*"],
      "@/config/*": ["./config/*"]
    }
  }
}
```

**Usage Examples:**
```typescript
// ✅ Good - Absolute paths
import { Button } from '@/common/components/ui';
import { useAppSelector } from '@/store/hooks';
import { loginUser } from '@/store/slices/auth';
import { APIService } from '@/services/api';

// ❌ Bad - Relative paths
import { Button } from '../../../common/components/ui';
```

## Redux Structure Details

### Slice Organization

Each slice follows this pattern:

```typescript
// store/slices/user/userSlice.ts
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { UserState } from './user.types';
import { fetchUsers, createUser, updateUser } from './userThunks';

const initialState: UserState = {
  users: [],
  loading: false,
  error: null,
};

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    // Sync actions
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    // Handle async thunks
    builder
      .addCase(fetchUsers.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchUsers.fulfilled, (state, action) => {
        state.loading = false;
        state.users = action.payload;
      })
      .addCase(fetchUsers.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      });
  },
});

export const { clearError } = userSlice.actions;
export default userSlice.reducer;
```

```typescript
// store/slices/user/userThunks.ts
import { createAsyncThunk } from '@reduxjs/toolkit';
import { APIService } from '@/services/api';
import { UserEndpoints } from '@/services/endpoints/user';
import { User, CreateUserPayload, UpdateUserPayload } from './user.types';

export const fetchUsers = createAsyncThunk(
  'user/fetchUsers',
  async (_, { rejectWithValue }) => {
    try {
      const response = await APIService.getInstance().get(
        UserEndpoints.GET_USERS
      );
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const createUser = createAsyncThunk(
  'user/createUser',
  async (payload: CreateUserPayload, { rejectWithValue }) => {
    try {
      const response = await APIService.getInstance().post(
        UserEndpoints.CREATE_USER,
        payload
      );
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);
```

```typescript
// store/slices/user/userSelectors.ts
import { RootState } from '@/store';
import { UserState } from './user.types';

export const selectUsers = (state: RootState): UserState['users'] =>
  state.user.users;

export const selectUserLoading = (state: RootState): boolean =>
  state.user.loading;

export const selectUserError = (state: RootState): string | null =>
  state.user.error;

export const selectUserById = (id: string) => (state: RootState) =>
  state.user.users.find((user) => user.id === id);
```

## API Service Pattern

### APIService Class

```typescript
// services/api/index.ts
import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { getAuthToken } from '@/utils/auth';

export class APIService {
  private static instance: AxiosInstance;

  static initialize(baseURL: string) {
    if (!APIService.instance) {
      APIService.instance = axios.create({
        baseURL,
        timeout: 10000,
        headers: {
          'Content-Type': 'application/json',
        },
      });

      // Request interceptor
      APIService.instance.interceptors.request.use(
        (config) => {
          const token = getAuthToken();
          if (token) {
            config.headers.Authorization = `Bearer ${token}`;
          }
          return config;
        },
        (error) => Promise.reject(error)
      );

      // Response interceptor
      APIService.instance.interceptors.response.use(
        (response) => response,
        (error) => {
          if (error.response?.status === 401) {
            // Handle unauthorized
          }
          return Promise.reject(error);
        }
      );
    }
  }

  static getInstance(): AxiosInstance {
    if (!APIService.instance) {
      throw new Error('APIService not initialized');
    }
    return APIService.instance;
  }
}
```

### Endpoint Definitions

```typescript
// services/endpoints/user/user.endpoints.ts
export const UserEndpoints = {
  GET_USERS: '/api/users',
  GET_USER_BY_ID: (id: string) => `/api/users/${id}`,
  CREATE_USER: '/api/users',
  UPDATE_USER: (id: string) => `/api/users/${id}`,
  DELETE_USER: (id: string) => `/api/users/${id}`,
} as const;
```

## Component Organization

### Common Components

**Structure:**
```
common/components/ui/Button/
├── index.ts              # Export
├── Button.tsx            # Component
├── Button.types.ts       # Types
└── Button.test.tsx       # Tests
```

**Usage:**
```typescript
// Wraps MUI Button for consistency
import { Button } from '@/common/components/ui';

<Button variant="primary" onClick={handleClick}>
  Submit
</Button>
```

### Feature Components

**Structure:**
```
components/layout/Sidebar/
├── index.ts
├── Sidebar.tsx
├── types.ts
└── sampleData.tsx
```

## Best Practices

### 1. When to Use Common vs. Feature Components

**Use `common/components/` when:**
- Component is used in 2+ different features
- Component is a base UI element (Button, Input, etc.)
- Component is a generic utility (Dialog, Modal, etc.)

**Use feature-specific `components/` when:**
- Component is only used in one feature
- Component is tightly coupled to a specific domain

### 2. Business Logic Separation

**Use custom hooks for business logic:**
```typescript
// app/(dashboard)/user/list/hooks/useUserList.ts
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchUsers, selectUsers } from '@/store/slices/user';

export const useUserList = () => {
  const dispatch = useAppDispatch();
  const users = useAppSelector(selectUsers);
  const loading = useAppSelector((state) => state.user.loading);

  const loadUsers = () => {
    dispatch(fetchUsers());
  };

  return {
    users,
    loading,
    loadUsers,
  };
};
```

### 3. Utility Functions

**Keep utilities pure and generic:**
```typescript
// ✅ Good - Pure utility
export const formatDate = (date: Date): string => {
  return date.toLocaleDateString();
};

// ❌ Bad - Business logic in utility
export const calculateUserDiscount = (user: User): number => {
  // This should be in a hook or service
};
```

### 4. Type Organization

**Types close to where they're used:**
- Slice types: `store/slices/user/user.types.ts`
- Component types: `components/Button/Button.types.ts`
- API types: `services/types/user.types.ts`
- Shared types: `common/types/` or `types/`

## Migration Guide

### Current Structure → New Structure

1. **Move layout components:**
   - `components/Sidebar/` → Keep (already correct)
   - `components/Topbar/` → Keep (already correct)
   - `components/ContentHeader/` → Keep (already correct)

2. **Create Redux store:**
   - Create `store/` directory
   - Set up slices following the pattern above

3. **Create API service:**
   - Create `services/api/` for APIService
   - Create `services/endpoints/` for endpoint definitions

4. **Organize pages:**
   - Group pages by feature in `app/(dashboard)/`
   - Add page-specific components and hooks

5. **Extract common code:**
   - Move reusable components to `common/components/`
   - Move shared hooks to `common/hooks/`
   - Move utilities to `common/utils/`

## Next Steps

1. Set up Redux store with initial slices
2. Create APIService class
3. Migrate existing components to new structure
4. Set up path aliases in `tsconfig.json`
5. Create example feature (e.g., User management) following the structure

## References

- [Next.js App Router Documentation](https://nextjs.org/docs/app)
- [Redux Toolkit Documentation](https://redux-toolkit.js.org/)
- [React Best Practices](https://react.dev/learn)
- Project guidelines: `organizing_best_guidelines.txt`

