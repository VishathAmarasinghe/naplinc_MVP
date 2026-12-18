/** Where images come from. Only the user's own uploads for now; stock and AI images come later (doc F42). */
export type AssetProvider = { search?(q: string): Promise<unknown[]>; fetch?(id: string): Promise<Buffer>; rights: string };

export const ASSET_PROVIDERS: Record<string, AssetProvider> = {
  upload: { rights: 'Uploaded by the user, who confirms they may use it' },
};
