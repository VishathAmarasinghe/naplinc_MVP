'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import { deleteContentPlan, listContentPlans } from '@/services/contentPlanningApi';

import { stashContentPlanForRoute } from '../contentPlanSession';
import { mapApiContentPlanListRow } from '../planApiMappers';
import { ContentPlan } from '../types';
import { PlanNewSeriesDialogV2 } from './PlanNewSeriesDialogV2';
import {
  AwardIcon,
  CalendarDaysIcon,
  CircleAlertIcon,
  EllipsisVerticalIcon,
  FileTextIcon,
  ListFilterIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  Trash2Icon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { Alert, AlertAction, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Field, FieldLabel } from '@/components/ui/field';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { OptionSelect } from '@/components/ui/option-select';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

const STATUS_BADGE_CLASS: Partial<Record<ContentPlan['status'], string>> = {
  completed: 'bg-success/10 text-success',
  in_progress: 'bg-warning/10 text-warning',
};

function monthLabel(date: string): string {
  return new Date(date).toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

export function ContentPlanningListView() {
  const router = useRouter();
  const authUser = useAppSelector((s) => s.auth.user) as
    { activeWorkspaceId?: string | null } | null | undefined;
  const workspaceId = authUser?.activeWorkspaceId ?? null;

  const [plans, setPlans] = React.useState<ContentPlan[]>([]);
  const [listLoading, setListLoading] = React.useState(false);
  const [listError, setListError] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedMonth, setSelectedMonth] = React.useState('all');
  const [selectedStatus, setSelectedStatus] = React.useState('all');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [deletingPlanId, setDeletingPlanId] = React.useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [deleteConfirmPlanId, setDeleteConfirmPlanId] = React.useState<string | null>(null);

  const loadPlans = React.useCallback(async () => {
    if (!workspaceId) {
      setPlans([]);
      return;
    }
    setListLoading(true);
    setListError(null);
    try {
      const res = await listContentPlans(workspaceId, { limit: 50 });
      setPlans(res.items.map((row) => mapApiContentPlanListRow(row)));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load plans';
      setListError(msg);
      setPlans([]);
    } finally {
      setListLoading(false);
    }
  }, [workspaceId]);

  React.useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const months = React.useMemo(
    () => ['all', ...new Set(plans.map((plan) => monthLabel(plan.createdAt)))],
    [plans],
  );

  const filteredPlans = React.useMemo(
    () =>
      plans.filter((plan) => {
        const searchMatch = plan.topic.toLowerCase().includes(searchQuery.trim().toLowerCase());
        const monthMatch = selectedMonth === 'all' || monthLabel(plan.createdAt) === selectedMonth;
        const statusMatch = selectedStatus === 'all' || plan.status === selectedStatus;
        return searchMatch && monthMatch && statusMatch;
      }),
    [plans, searchQuery, selectedMonth, selectedStatus],
  );

  const groupedPlans = React.useMemo(
    () =>
      filteredPlans.reduce<Record<string, ContentPlan[]>>((acc, plan) => {
        const groupKey = monthLabel(plan.createdAt);
        acc[groupKey] = [...(acc[groupKey] ?? []), plan];
        return acc;
      }, {}),
    [filteredPlans],
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || selectedMonth !== 'all' || selectedStatus !== 'all';

  const handlePlanReady = (plan: ContentPlan) => {
    setDialogOpen(false);
    stashContentPlanForRoute(plan);
    void loadPlans();
    router.push(`/content-planning/${plan.id}`);
  };

  const openDeleteConfirm = (planId: string) => {
    setDeleteConfirmPlanId(planId);
    setDeleteConfirmOpen(true);
  };

  const closeDeleteConfirm = () => {
    setDeleteConfirmOpen(false);
    setDeleteConfirmPlanId(null);
  };

  const confirmDeletePlan = async () => {
    if (!workspaceId || !deleteConfirmPlanId) return;
    const planId = deleteConfirmPlanId;
    setDeletingPlanId(planId);
    try {
      await deleteContentPlan(workspaceId, planId);
      setPlans((prev) => prev.filter((p) => p.id !== planId));
      closeDeleteConfirm();
    } catch (e) {
      setListError(e instanceof Error ? e.message : 'Failed to delete plan');
    } finally {
      setDeletingPlanId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {!workspaceId ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertDescription>Select a workspace to load and create content plans.</AlertDescription>
        </Alert>
      ) : null}
      {listError ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{listError}</AlertDescription>
          <AlertAction>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Dismiss"
              onClick={() => setListError(null)}
            >
              <XIcon />
            </Button>
          </AlertAction>
        </Alert>
      ) : null}
      {listLoading ? <Progress value={null} /> : null}

      <div className="flex flex-col @3xl/page:flex-row gap-4 justify-between items-stretch @3xl/page:items-center">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">Content Planning</h1>
          <p className="text-sm text-muted-foreground">
            Build structured content series and move from ideas to production faster.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 @3xl/page:justify-end">
          <InputGroup className="w-full sm:w-65">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Search plans"
              placeholder="Search plans"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </InputGroup>
          <Popover>
            <PopoverTrigger render={<Button variant="outline" />}>
              <ListFilterIcon data-icon="inline-start" />
              Filters
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 gap-4 p-4">
              <PopoverTitle>Filter plans</PopoverTitle>
              <Field>
                <FieldLabel htmlFor="month-filter">Month</FieldLabel>
                <OptionSelect
                  id="month-filter"
                  className="w-full"
                  options={months.map((month) => ({
                    value: month,
                    label: month === 'all' ? 'All months' : month,
                  }))}
                  value={selectedMonth}
                  onValueChange={setSelectedMonth}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="status-filter">Status</FieldLabel>
                <OptionSelect
                  id="status-filter"
                  className="w-full"
                  options={STATUS_FILTER_OPTIONS}
                  value={selectedStatus}
                  onValueChange={setSelectedStatus}
                />
              </Field>
              <Button
                variant="ghost"
                onClick={() => {
                  setSelectedMonth('all');
                  setSelectedStatus('all');
                }}
              >
                Clear filters
              </Button>
            </PopoverContent>
          </Popover>
          <Button onClick={() => setDialogOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            Plan New Series
          </Button>
        </div>
      </div>

      {filteredPlans.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarDaysIcon />
            </EmptyMedia>
            <EmptyTitle>
              {hasActiveFilters ? 'No plans match your filters' : 'No content plans yet'}
            </EmptyTitle>
            <EmptyDescription>
              {hasActiveFilters
                ? 'Try adjusting search or filters, or start a new series.'
                : 'Create your first structured series. Completed runs save strategy and post details to your workspace.'}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => setDialogOpen(true)}>Plan your first series</Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="flex flex-col gap-5">
          {Object.entries(groupedPlans).map(([group, groupItems]) => (
            <div className="flex flex-col gap-3" key={group}>
              <div className="flex gap-2 items-center">
                <CalendarDaysIcon className="size-4" />
                <h6 className="text-base font-medium">{group}</h6>
              </div>
              <div className="grid grid-cols-1 @xl/page:grid-cols-2 @4xl/page:grid-cols-3 @min-[90rem]/page:grid-cols-4 @min-[125rem]/page:grid-cols-6 gap-4">
                {groupItems.map((plan) => (
                  <Card
                    key={plan.id}
                    className="relative h-full gap-4 p-5 transition-shadow hover:shadow-md hover:ring-primary/40"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <SparklesIcon className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-medium tracking-tight">
                          {/* The link covers the whole card; the menu button sits above it. */}
                          <Link
                            href={`/content-planning/${plan.id}`}
                            className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                            onClick={() => stashContentPlanForRoute(plan)}
                          >
                            {plan.topic}
                          </Link>
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                          {plan.insight}
                        </p>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="relative z-1"
                              aria-label={`Actions for ${plan.topic}`}
                              disabled={deletingPlanId === plan.id}
                            />
                          }
                        >
                          <EllipsisVerticalIcon />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuGroup>
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => openDeleteConfirm(plan.id)}
                            >
                              <Trash2Icon />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="secondary">
                        <FileTextIcon data-icon="inline-start" />
                        {`${plan.postCount} posts`}
                      </Badge>
                      <Badge variant="outline" className="border-primary/40 text-primary">
                        <AwardIcon data-icon="inline-start" />
                        {plan.goal}
                      </Badge>
                      <Badge
                        variant="secondary"
                        className={cn('capitalize', STATUS_BADGE_CLASS[plan.status])}
                      >
                        {plan.status.replace('_', ' ')}
                      </Badge>
                    </div>
                    <p className="mt-auto flex items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
                      <CalendarDaysIcon className="size-4" />
                      Created {new Date(plan.createdAt).toLocaleDateString()}
                    </p>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={deleteConfirmOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) closeDeleteConfirm();
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Delete this content plan?</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2.5">
              <p className="text-sm text-foreground">
                All your data and documents related to this plan will be deleted. This cannot be
                undone.
              </p>
              {deleteConfirmPlanId ? (
                <p className="text-sm text-muted-foreground">
                  Plan:{' '}
                  <strong>
                    {plans.find((p) => p.id === deleteConfirmPlanId)?.topic ?? 'Untitled'}
                  </strong>
                </p>
              ) : null}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={closeDeleteConfirm}
              disabled={Boolean(deletingPlanId)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => void confirmDeletePlan()}
              disabled={Boolean(deletingPlanId)}
            >
              {deletingPlanId ? 'Deleting…' : 'Delete plan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PlanNewSeriesDialogV2
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onComplete={handlePlanReady}
      />
    </div>
  );
}
