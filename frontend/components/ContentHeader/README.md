# ContentHeader Component

A reusable component that displays breadcrumbs and page title, automatically generated from menu navigation state.

## Features

- ✅ **Automatic breadcrumb generation** from menu structure
- ✅ **Dynamic title** based on active menu item
- ✅ **Fully optional** - can be hidden or customized
- ✅ **Customizable titles** - override default titles
- ✅ **Clickable breadcrumbs** - navigate on click
- ✅ **State-based** - works with `activeItemId` and `activeSubItemId`

## Basic Usage

```tsx
import { ContentHeader } from '../components/ContentHeader';

<ContentHeader
  sections={menuData}
  activeItemId={activeItemId}
  activeSubItemId={activeSubItemId}
  onBreadcrumbClick={handleItemClick}
/>;
```

## Hide Components

### Hide breadcrumb only:

```tsx
<ContentHeader
  sections={menuData}
  activeItemId={activeItemId}
  showBreadcrumb={false} // Hide breadcrumb
  showTitle={true} // Show title
/>
```

### Hide title only:

```tsx
<ContentHeader
  sections={menuData}
  activeItemId={activeItemId}
  showBreadcrumb={true} // Show breadcrumb
  showTitle={false} // Hide title
/>
```

### Hide both (component won't render):

```tsx
<ContentHeader
  sections={menuData}
  activeItemId={activeItemId}
  showBreadcrumb={false}
  showTitle={false}
/>
```

## Custom Title

Override the automatic title:

```tsx
<ContentHeader
  sections={menuData}
  activeItemId={activeItemId}
  title="Custom Page Title" // Overrides menu item title
/>
```

## Custom Breadcrumbs

Provide custom breadcrumb items:

```tsx
<ContentHeader
  sections={menuData}
  activeItemId={activeItemId}
  breadcrumbs={[
    { id: 'home', label: 'Home', path: '/' },
    { id: 'custom', label: 'Custom Page', onClick: () => navigate('/custom') },
  ]}
/>
```

## Custom Home Label

Change the home breadcrumb label:

```tsx
<ContentHeader
  sections={menuData}
  activeItemId={activeItemId}
  homeLabel="Dashboard" // Default is "Home"
  homePath="/dashboard"
/>
```

## Props

| Prop                | Type                                           | Default      | Description                                        |
| ------------------- | ---------------------------------------------- | ------------ | -------------------------------------------------- |
| `sections`          | `MenuSection[]`                                | **required** | Menu sections data                                 |
| `activeItemId`      | `string?`                                      | -            | Active menu item ID                                |
| `activeSubItemId`   | `string?`                                      | -            | Active sub-item ID                                 |
| `title`             | `string?`                                      | -            | Custom page title (overrides auto-generated)       |
| `breadcrumbs`       | `BreadcrumbItem[]?`                            | -            | Custom breadcrumb items (overrides auto-generated) |
| `showBreadcrumb`    | `boolean`                                      | `true`       | Show/hide breadcrumb section                       |
| `showTitle`         | `boolean`                                      | `true`       | Show/hide title section                            |
| `onBreadcrumbClick` | `(itemId: string, subItemId?: string) => void` | -            | Callback when breadcrumb is clicked                |
| `homeLabel`         | `string`                                       | `"Home"`     | Label for home breadcrumb                          |
| `homePath`          | `string?`                                      | -            | Path/ID for home breadcrumb                        |

## Examples

### Remove from page completely:

Simply don't include the component, or set both `showBreadcrumb` and `showTitle` to `false`.

### Change title only:

```tsx
<ContentHeader
  sections={menuData}
  activeItemId={activeItemId}
  title="My Custom Title"
  showBreadcrumb={false} // Hide breadcrumb
/>
```

### Breadcrumb only (no title):

```tsx
<ContentHeader
  sections={menuData}
  activeItemId={activeItemId}
  showTitle={false} // Hide title
/>
```
