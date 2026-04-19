# Naplinc Database Schema Design

This document outlines the database schema for the Naplinc SaaS application. The design is optimized for high scalability (1M+ users), multi-tenancy (Workspaces), and flexible LinkedIn account management.

## Core Architectural Principles

1.  **Multi-tenancy via Workspaces**: Every operational entity (Posts, Accounts, Boards) is tied to a `WorkspaceID`. This ensures strict data isolation and effortless team onboarding.
2.  **UUIDs for Primary Keys**: All tables use UUIDs to support future database sharding and global data distribution.
3.  **Normalized vs. Performant**: The schema is normalized for consistency but designed with common query patterns in mind (e.g., Post status indexing for the Scheduler).

---

## 1. Authentication & Users

### `users`
Core user table for authentication and basic profile management.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | Unique identifier for the user. |
| `email` | String (Unique) | User's primary email address. |
| `password_hash` | String? | Hashed password for local auth (null for OAuth-only users). |
| `name` | String? | Full name of the user. |
| `avatar_url` | String? | URL to the user's profile picture. |
| `role` | Enum | System-level role (`ADMIN`, `USER`). |
| `created_at` | Timestamp | Account creation date. |
| `updated_at` | Timestamp | Last profile update. |

---

## 2. Workspaces & Team Management

### `workspaces`
The primary container for all user data and collaboration.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | Unique identifier for the workspace. |
| `name` | String | Workspace name (e.g., "Personal Brand", "Marketing Agency"). |
| `owner_id` | UUID (FK) | Reference to the `User` who owns the workspace. |
| `created_at` | Timestamp | Date created. |

### `workspace_members`
Junction table for users belonging to workspaces (Teams).

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | Unique ID. |
| `workspace_id` | UUID (FK) | Reference to `workspaces`. |
| `user_id` | UUID (FK) | Reference to `users`. |
| `role` | Enum | Member role (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`). |
| `joined_at` | Timestamp | Date the user joined the workspace. |

---

## 3. LinkedIn Integration

### `linkedin_accounts`
Personal LinkedIn profiles connected via OAuth.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | Unique ID. |
| `workspace_id` | UUID (FK) | Reference to `workspaces`. |
| `linkedin_id` | String | The external LinkedIn member ID (URN). |
| `name` | String | Name displayed on LinkedIn. |
| `profile_url` | String | Link to the LinkedIn profile. |
| `avatar_url` | String? | LinkedIn profile picture. |
| `is_active` | Boolean | Whether the connection is currently valid. |
| `connected_by` | UUID (FK) | Reference to `users` who initiated the connection. |

### `linkedin_pages`
LinkedIn Company Profiles managed within a workspace.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | Unique ID. |
| `workspace_id` | UUID (FK) | Reference to `workspaces`. |
| `linkedin_id` | String | The external LinkedIn Organization ID (URN). |
| `name` | String | Name of the company page. |
| `avatar_url` | String? | Page logo. |
| `is_active` | Boolean | Connectivity status. |

---

## 4. Content & Post Management

### `posts`
The central entity for content creation and scheduling.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | Unique ID. |
| `workspace_id` | UUID (FK) | Reference to `workspaces`. |
| `author_id` | UUID (FK) | Reference to `users` who created the post. |
| `content` | Text | The actual post text (supports markdown). |
| `status` | Enum | `DRAFT`, `SCHEDULED`, `PUBLISHED`, `FAILED`. |
| `scheduled_at` | Timestamp? | When the post is set to be published. |
| `published_at` | Timestamp? | Actual publication time. |
| `linkedin_post_id` | String? | Resulting ID of the post on LinkedIn after publishing. |
| `linkedin_account_id`| UUID (FK)? | Target personal account. |
| `linkedin_page_id` | UUID (FK)? | Target company page. |
| `column_id` | UUID (FK) | Reference to `kanban_columns`. |
| `created_at` | Timestamp | |
| `updated_at` | Timestamp | |

### `post_assets`
Media associated with posts (Images, Videos, Carousels).

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | |
| `post_id` | UUID (FK) | |
| `type` | Enum | `IMAGE`, `VIDEO`, `DOCUMENT` (for Carousels). |
| `url` | String | Storage URL (e.g., S3). |
| `order` | Integer | Order inside a carousel/multi-image post. |

---

## 5. Kanban Board & Organization

### `kanban_columns`
One board exists implicitly per workspace; this table defines its structure.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | |
| `workspace_id` | UUID (FK) | |
| `title` | String | Column name (e.g., "Ideas", "Review", "Approved"). |
| `order` | Integer | Visual position on the board. |
| `is_default` | Boolean | Whether new posts drop into this column by default. |

---

## 6. AI Features & Analytics

### `ai_voice_profiles`
Learned voice metadata for the "Voice Twin" feature.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | |
| `workspace_id` | UUID (FK) | |
| `name` | String | Profile nickname (e.g., "Professional Seth"). |
| `tone_data` | JSON | Descriptors of style, vocabulary, and humor levels. |
| `sample_posts` | JSON | Examples used to train the profile. |

### `post_analytics`
Daily metric snapshots for published posts.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | |
| `post_id` | UUID (FK) | |
| `recorded_at` | Timestamp | Snapshot date. |
| `likes` | Integer | |
| `comments` | Integer | |
| `shares` | Integer | |
| `impressions` | Integer | |

---

## 7. Subscription & Billing

### `plans`
Tier definitions and limits.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | |
| `name` | String | "Free", "Creator", "Growth", "Pro". |
| `posts_limit` | Integer | Posts per month. |
| `accounts_limit`| Integer | LinkedIn profiles allowed. |
| `seats_limit` | Integer | Team members allowed. |

### `subscriptions`
User/Workspace billing state.

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID (PK) | |
| `workspace_id` | UUID (FK) | |
| `plan_id` | UUID (FK) | |
| `status` | Enum | `ACTIVE`, `PAST_DUE`, `CANCELED`. |
| `stripe_sub_id` | String | External billing reference. |
| `current_period_end`| Timestamp | |

---

## Relationships Diagram (Mermaid)

```mermaid
erDiagram
    USER ||--o{ WORKSPACE_MEMBER : belongs_to
    WORKSPACE ||--o{ WORKSPACE_MEMBER : has
    WORKSPACE ||--o{ LINKEDIN_ACCOUNT : owns
    WORKSPACE ||--o{ LINKEDIN_PAGE : owns
    WORKSPACE ||--o{ POST : contains
    WORKSPACE ||--o{ KANBAN_COLUMN : defines
    WORKSPACE ||--o{ AI_VOICE_PROFILE : uses
    POST ||--o{ POST_ASSET : has
    POST ||--o{ POST_ANALYTICS : tracks
    KANBAN_COLUMN ||--o{ POST : classifies
    PLAN ||--o{ SUBSCRIPTION : defines
    WORKSPACE ||--o| SUBSCRIPTION : has
```
