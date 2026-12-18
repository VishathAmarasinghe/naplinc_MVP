"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Separator } from "@/components/ui/separator";
import {
  buildIconSvgUrl,
  DEFAULT_ICON_COLOR,
  fetchCollectionIcons,
  fetchIconCollections,
  getIconServerBaseUrl,
} from "@/lib/icons/iconServer";

const ICONS_BATCH_SIZE = 12;

type CollectionMeta = {
  prefix: string;
  title: string;
  total?: number;
};

type CollectionIconsState = {
  loading: boolean;
  icons: string[];
  error?: string;
};

type IconLibraryPanelProps = {
  iconColor?: string;
  maxIconsHeight?: number;
  onSelectIcon: (prefix: string, name: string) => void;
};

export function IconLibraryPanel({
  iconColor = DEFAULT_ICON_COLOR,
  maxIconsHeight = 220,
  onSelectIcon,
}: IconLibraryPanelProps) {
  const iconServerBaseUrl = useMemo(() => getIconServerBaseUrl(), []);

  const [collections, setCollections] = useState<CollectionMeta[]>([]);
  const [collectionsLoading, setCollectionsLoading] = useState(false);
  const [collectionsError, setCollectionsError] = useState<string | null>(null);
  const [expandedCollection, setExpandedCollection] = useState<string>("");
  const [iconsByCollection, setIconsByCollection] = useState<
    Record<string, CollectionIconsState>
  >({});
  const [visibleCountByCollection, setVisibleCountByCollection] = useState<
    Record<string, number>
  >({});
  const [searchQuery, setSearchQuery] = useState("");
  const gridRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const loadCollectionIcons = useCallback(async (prefix: string) => {
    setIconsByCollection((prev) => {
      const existing = prev[prefix];
      if (existing?.loading || existing?.icons.length) {
        return prev;
      }
      return {
        ...prev,
        [prefix]: { loading: true, icons: [] },
      };
    });

    try {
      const icons = await fetchCollectionIcons(prefix);
      setIconsByCollection((prev) => ({
        ...prev,
        [prefix]: { loading: false, icons },
      }));
    } catch (error) {
      setIconsByCollection((prev) => ({
        ...prev,
        [prefix]: {
          loading: false,
          icons: [],
          error:
            error instanceof Error
              ? error.message
              : "Unable to load icons for this collection.",
        },
      }));
    }
  }, []);

  const loadCollections = useCallback(async () => {
    setCollectionsLoading(true);
    setCollectionsError(null);
    try {
      const nextCollections = await fetchIconCollections();
      setCollections(nextCollections);
      if (nextCollections.length) {
        setExpandedCollection(nextCollections[0].prefix);
      }
    } catch (error) {
      setCollections([]);
      setCollectionsError(
        error instanceof Error
          ? error.message
          : "Unable to load icon collections. Is icons-server running?"
      );
    } finally {
      setCollectionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCollections();
  }, [loadCollections]);

  useEffect(() => {
    if (!expandedCollection) return;
    const current = iconsByCollection[expandedCollection];
    if (current?.loading || current?.icons.length) return;
    void loadCollectionIcons(expandedCollection);
  }, [expandedCollection, iconsByCollection, loadCollectionIcons]);

  useEffect(() => {
    if (!expandedCollection) return;

    const collectionData = iconsByCollection[expandedCollection];
    const totalIcons = collectionData?.icons.length || 0;
    if (!totalIcons) return;

    const currentVisible =
      visibleCountByCollection[expandedCollection] || ICONS_BATCH_SIZE;
    if (currentVisible >= totalIcons) return;

    const grid = gridRefs.current[expandedCollection];
    if (!grid) return;

    if (grid.scrollHeight <= grid.clientHeight) {
      setVisibleCountByCollection((prev) => ({
        ...prev,
        [expandedCollection]: Math.min(
          (prev[expandedCollection] || ICONS_BATCH_SIZE) + ICONS_BATCH_SIZE,
          totalIcons
        ),
      }));
    }
  }, [expandedCollection, iconsByCollection, visibleCountByCollection]);

  if (collectionsLoading) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (collectionsError) {
    return (
      <p className="rounded-md border border-destructive/30 bg-destructive/5 px-2 py-2 text-xs text-destructive">
        {collectionsError}
      </p>
    );
  }

  if (!collections.length) {
    return (
      <p className="text-xs text-muted-foreground">
        No icon collections found. Start icons-server on port 4000.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        Served from{" "}
        <span className="font-mono text-foreground/80">{iconServerBaseUrl}</span>
        . Click an icon to add it to the layout.
      </p>
      <Input
        placeholder="Search icons by name..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        className="h-8 text-xs"
      />
      <Accordion
        type="single"
        collapsible
        value={expandedCollection}
        onValueChange={(value) => setExpandedCollection(value)}
        className="w-full"
      >
        {collections.map((collection) => {
          const collectionData = iconsByCollection[collection.prefix];
          const visibleCount =
            visibleCountByCollection[collection.prefix] || ICONS_BATCH_SIZE;
          const visibleIcons = (collectionData?.icons || []).slice(0, visibleCount);
          const normalizedQuery = searchQuery.trim().toLowerCase();
          const filteredVisibleIcons = normalizedQuery
            ? visibleIcons.filter((iconName) =>
                iconName.toLowerCase().includes(normalizedQuery)
              )
            : visibleIcons;
          const filteredTotalCount = normalizedQuery
            ? (collectionData?.icons || []).filter((iconName) =>
                iconName.toLowerCase().includes(normalizedQuery)
              ).length
            : collectionData?.icons.length || 0;

          return (
            <AccordionItem
              key={collection.prefix}
              value={collection.prefix}
              className="border border-border px-2"
            >
              <AccordionTrigger className="py-2 text-xs font-semibold hover:no-underline">
                {collection.prefix}
              </AccordionTrigger>
              <AccordionContent className="pb-3">
                <p className="text-[10px] text-muted-foreground">
                  {collection.title}
                  {typeof collection.total === "number"
                    ? ` · ${collection.total} icons`
                    : ""}
                </p>
                <Separator className="my-2" />

                {collectionData?.loading ? (
                  <div className="flex justify-center py-3">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                ) : collectionData?.error ? (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    {collectionData.error}
                  </p>
                ) : (
                  <div
                    ref={(node) => {
                      gridRefs.current[collection.prefix] = node;
                    }}
                    onScroll={(event) => {
                      const target = event.currentTarget;
                      const threshold = 24;
                      const reachedBottom =
                        target.scrollTop + target.clientHeight >=
                        target.scrollHeight - threshold;
                      if (!reachedBottom || !collectionData?.icons.length) {
                        return;
                      }
                      setVisibleCountByCollection((prev) => {
                        const current =
                          prev[collection.prefix] || ICONS_BATCH_SIZE;
                        const next = Math.min(
                          current + ICONS_BATCH_SIZE,
                          collectionData.icons.length
                        );
                        if (next === current) return prev;
                        return { ...prev, [collection.prefix]: next };
                      });
                    }}
                    className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1.5 overflow-auto rounded-md"
                    style={{ maxHeight: maxIconsHeight }}
                  >
                    {filteredVisibleIcons.map((iconName) => (
                      <button
                        key={`${collection.prefix}-${iconName}`}
                        type="button"
                        title={iconName}
                        onClick={() =>
                          onSelectIcon(collection.prefix, iconName)
                        }
                        className="flex flex-col items-center gap-0.5 rounded-md border border-transparent p-1.5 transition-colors hover:border-border hover:bg-muted/60"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={buildIconSvgUrl(
                            collection.prefix,
                            iconName,
                            iconColor
                          )}
                          alt={iconName}
                          className="h-8 w-8 object-contain"
                        />
                        <span className="max-w-full truncate text-[9px] text-muted-foreground">
                          {iconName}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {!collectionData?.loading &&
                  !collectionData?.error &&
                  normalizedQuery &&
                  filteredVisibleIcons.length === 0 && (
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      No icons match &quot;{searchQuery}&quot; in this collection.
                    </p>
                  )}
                {!collectionData?.loading &&
                  !collectionData?.error &&
                  filteredTotalCount > filteredVisibleIcons.length && (
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      Showing {filteredVisibleIcons.length} of {filteredTotalCount}.
                      Scroll to load more.
                    </p>
                  )}
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}
