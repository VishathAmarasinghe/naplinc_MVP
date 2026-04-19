export interface WorkspaceSummary {
  /** Primary key (UUID). Shown in the UI and used as the stable identifier. */
  id: string;
  name: string;
  /** Data URL or app-relative image path for UI preview. */
  imageUrl: string | null;
  ownerDisplayName: string;
  memberCount: number;
  createdAtLabel: string;
}
