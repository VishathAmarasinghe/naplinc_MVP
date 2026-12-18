/**
 * Defaults for Agent2 tool integration tests. Override with env when needed.
 *
 * AGENT2_TEST_WORKSPACE_ID
 * AGENT2_TEST_PLAN_ID
 * AGENT2_TEST_ASSET_ID
 */
export const integrationContext = {
  workspaceId:
    process.env.AGENT2_TEST_WORKSPACE_ID ?? "80dde395-28a5-4ab6-8a06-9a25da80be32",
  planId: process.env.AGENT2_TEST_PLAN_ID ?? "8b48a590-1d26-4ab9-8c76-8fc00d1e476e",
  assetId: process.env.AGENT2_TEST_ASSET_ID ?? "5b21e90c-745a-4428-a8fe-6510bc02d600",
} as const;
