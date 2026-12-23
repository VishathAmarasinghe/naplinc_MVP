import { z } from "zod";
import { tool } from "langchain";

const COLLECTIONS = [
  { prefix: "material-symbols", label: "Material Symbols" },
  { prefix: "ph", label: "Phosphor" },
  { prefix: "tabler", label: "Tabler" },
  { prefix: "heroicons", label: "Heroicons" },
  { prefix: "fluent", label: "Fluent" },
  { prefix: "logos", label: "Logos" },
];

export function executeListIconCollections(): { collections: typeof COLLECTIONS } {
  return { collections: COLLECTIONS };
}

export function createListIconCollectionsTool() {
  return tool(
    async () => JSON.stringify(executeListIconCollections()),
    {
      name: "list_icon_collections",
      description: "List allowed icon collection prefixes for this product.",
      schema: z.object({}),
    }
  );
}
