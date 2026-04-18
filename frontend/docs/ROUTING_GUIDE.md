# Routing & Navigation Guide

This guide explains how the dashboard template handles routing, page navigation, and breadcrumb integration.

## Overview

The template uses **Next.js App Router** for routing, with automatic synchronization between:
- Menu navigation (Sidebar)
- URL paths
- Breadcrumbs (ContentHeader)
- Page content

## Architecture

### 1. **Menu Structure → Routes Mapping**

Menu items in `components/Sidebar/sampleData.tsx` define routes via the `path` property:

```tsx
{
  id: 'app',
  title: 'App',
  icon: <DashboardIcon />,
  path: '/app',  // ← This becomes the route
},
{
  id: 'user',
  title: 'User',
  icon: <PersonIcon />,
  path: '/user',
  subItems: [
    {
      id: 'profile',
      title: 'Profile',
      path: '/user/profile',  // ← Sub-item route
    },
  ],
}
```

### 2. **Route Path Structure**

Routes follow this pattern:
- **Main items**: `/app`, `/ecommerce`, `/user`, etc.
- **Sub-items**: `/user/profile`, `/user/cards`, `/product/list`, etc.

### 3. **Page File Structure**

Create pages in `app/` directory matching your menu paths:

```
app/
  app/
    page.tsx          → /app route
  ecommerce/
    page.tsx          → /ecommerce route
  user/
    page.tsx          → /user route (parent)
    profile/
      page.tsx        → /user/profile route
    cards/
      page.tsx        → /user/cards route
    list/
      page.tsx        → /user/list route
  product/
    page.tsx          → /product route
    list/
      page.tsx        → /product/list route
```

## Implementation Steps

### Step 1: Create Page Files

For each menu item with a `path`, create a corresponding page:

**Example: `/app` route**

Create `app/app/page.tsx`:

```tsx
'use client';

import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { Box } from '@mui/material';
import { usePathname } from 'next/navigation';
import { getActiveIdsFromPath } from '@/utils/routing';

export default function AppPage() {
  const pathname = usePathname();
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(
    sampleMenuData,
    pathname
  );

  return (
    <Box>
      <ContentHeader
        sections={sampleMenuData}
        activeItemId={activeItemId}
        activeSubItemId={activeSubItemId}
      />
      <Box sx={{ p: 3 }}>
        <h1>App Dashboard</h1>
        <p>This is the App page content.</p>
      </Box>
    </Box>
  );
}
```

**Example: `/user/profile` route**

Create `app/user/profile/page.tsx`:

```tsx
'use client';

import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { Box } from '@mui/material';
import { usePathname } from 'next/navigation';
import { getActiveIdsFromPath } from '@/utils/routing';

export default function UserProfilePage() {
  const pathname = usePathname();
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(
    sampleMenuData,
    pathname
  );

  return (
    <Box>
      <ContentHeader
        sections={sampleMenuData}
        activeItemId={activeItemId}
        activeSubItemId={activeSubItemId}
      />
      <Box sx={{ p: 3 }}>
        <h1>User Profile</h1>
        <p>This is the User Profile page content.</p>
      </Box>
    </Box>
  );
}
```

### Step 2: Update Main Layout

Update `app/page.tsx` to use Next.js routing:

```tsx
'use client';

import { Box, Toolbar } from '@mui/material';
import { Sidebar } from '../components/Sidebar';
import { Topbar } from '../components/Topbar';
import { sampleMenuData } from '../components/Sidebar/sampleData';
import { SIDEBAR_WIDTHS } from '../constants';
import { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getActiveIdsFromPath } from '../utils/routing';

export default function Home() {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);

  // Get active IDs from current pathname
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(
    sampleMenuData,
    pathname
  );

  const handleItemClick = (itemId: string, subItemId?: string) => {
    // Find the menu item
    const section = sampleMenuData.find((s) =>
      s.items.some((item) => item.id === itemId)
    );
    if (!section) return;

    const item = section.items.find((i) => i.id === itemId);
    if (!item) return;

    const subItem = subItemId
      ? item.subItems?.find((sub) => sub.id === subItemId)
      : undefined;

    // Navigate using Next.js router
    if (subItem && subItem.path) {
      router.push(subItem.path);
    } else if (item.path) {
      router.push(item.path);
    }
  };

  const handleSidebarOpenChange = (open: boolean) => {
    setSidebarOpen(open);
  };

  return (
    <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar
        sections={sampleMenuData}
        activeItemId={activeItemId}
        activeSubItemId={activeSubItemId}
        onItemClick={handleItemClick}
        open={sidebarOpen}
        onOpenChange={handleSidebarOpenChange}
      />
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'background.default',
        }}
      >
        <Topbar
          sidebarOpen={sidebarOpen}
          sidebarWidth={SIDEBAR_WIDTHS.EXPANDED}
          sidebarCollapsedWidth={SIDEBAR_WIDTHS.COLLAPSED}
          // ... other props
        />
        <Toolbar />
        {/* Page content will be rendered here via Next.js routing */}
      </Box>
    </Box>
  );
}
```

### Step 3: Update Sidebar to Use Router

The Sidebar component already supports `onItemClick`, which we connect to routing in Step 2.

### Step 4: Update ContentHeader for Navigation

Update `components/ContentHeader/ContentHeader.tsx` to use Next.js router:

```tsx
// Add this import
import { useRouter } from 'next/navigation';

// In the component:
const router = useRouter();

// Update handleBreadcrumbClick:
const handleBreadcrumbClick = (breadcrumbItem: BreadcrumbItem) => {
  if (breadcrumbItem.path) {
    router.push(breadcrumbItem.path);
  } else if (breadcrumbItem.onClick) {
    breadcrumbItem.onClick();
  }
};
```

## How It Works

### 1. **URL → Active State**

When a user navigates to `/user/profile`:
1. `usePathname()` gets the current pathname
2. `getActiveIdsFromPath()` finds matching menu item
3. Returns `{ activeItemId: 'user', activeSubItemId: 'profile' }`
4. Sidebar highlights the active items
5. Breadcrumb shows: Home > User > Profile

### 2. **Menu Click → URL Change**

When user clicks a menu item:
1. `handleItemClick` is called with item IDs
2. Finds the menu item and gets its `path`
3. Calls `router.push(path)` to navigate
4. URL changes, triggering re-render
5. Active state updates automatically

### 3. **Breadcrumb Click → Navigation**

When user clicks a breadcrumb:
1. Breadcrumb has the `path` property
2. `router.push(path)` navigates to that route
3. URL changes, page updates

## Best Practices

### 1. **Consistent Path Naming**

Use consistent path patterns:
- ✅ `/user/profile`
- ✅ `/user/cards`
- ❌ `/users/profile` (inconsistent)

### 2. **Default Routes**

For parent items with sub-items, you can:
- Create a default page at `/user/page.tsx` (shows when `/user` is accessed)
- Or redirect to first sub-item:

```tsx
// app/user/page.tsx
'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function UserPage() {
  const router = useRouter();
  
  useEffect(() => {
    // Redirect to first sub-item
    router.replace('/user/profile');
  }, [router]);

  return null;
}
```

### 3. **404 Handling**

Create `app/not-found.tsx` for unmatched routes:

```tsx
export default function NotFound() {
  return (
    <div>
      <h1>404 - Page Not Found</h1>
    </div>
  );
}
```

### 4. **Loading States**

Create `app/loading.tsx` for loading states:

```tsx
export default function Loading() {
  return <div>Loading...</div>;
}
```

## Example: Complete Page Setup

### Menu Data (`sampleData.tsx`)

```tsx
{
  id: 'user',
  title: 'User',
  icon: <PersonIcon />,
  path: '/user',
  subItems: [
    { id: 'profile', title: 'Profile', path: '/user/profile' },
    { id: 'cards', title: 'Cards', path: '/user/cards' },
  ],
}
```

### File Structure

```
app/
  user/
    page.tsx          → Handles /user (can redirect or show default)
    profile/
      page.tsx        → Handles /user/profile
    cards/
      page.tsx        → Handles /user/cards
```

### Page Template

Each page follows this pattern:

```tsx
'use client';

import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { Box } from '@mui/material';
import { usePathname } from 'next/navigation';
import { getActiveIdsFromPath } from '@/utils/routing';

export default function YourPage() {
  const pathname = usePathname();
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(
    sampleMenuData,
    pathname
  );

  return (
    <Box>
      <ContentHeader
        sections={sampleMenuData}
        activeItemId={activeItemId}
        activeSubItemId={activeSubItemId}
      />
      {/* Your page content here */}
    </Box>
  );
}
```

## Troubleshooting

### Issue: Breadcrumb not updating
**Solution**: Ensure `activeItemId` and `activeSubItemId` are passed to ContentHeader from `getActiveIdsFromPath()`.

### Issue: URL not changing on menu click
**Solution**: Check that `handleItemClick` uses `router.push()` with the correct path.

### Issue: Active state not highlighting
**Solution**: Verify menu item `path` matches the actual route pathname.

### Issue: 404 on page load
**Solution**: Ensure page file exists at the correct path matching the menu item's `path` property.

## Summary

1. **Menu items define routes** via `path` property
2. **Create page files** matching menu paths in `app/` directory
3. **Use `getActiveIdsFromPath()`** to sync URL with active state
4. **Use `router.push()`** for navigation
5. **Breadcrumbs auto-update** based on active IDs

This creates a seamless connection between menu navigation, URLs, and breadcrumbs!

