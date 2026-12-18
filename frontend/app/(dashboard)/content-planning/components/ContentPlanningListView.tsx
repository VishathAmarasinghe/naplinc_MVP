'use client';

import * as React from 'react';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import FilterListRoundedIcon from '@mui/icons-material/FilterListRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import WorkspacePremiumRoundedIcon from '@mui/icons-material/WorkspacePremiumRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import FiberManualRecordRoundedIcon from '@mui/icons-material/FiberManualRecordRounded';
import {
  Alert,
  alpha,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  LinearProgress,
  Menu,
  MenuItem,
  Popover,
  Select,
  type SelectChangeEvent,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useRouter } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import { deleteContentPlan, listContentPlans } from '@/services/contentPlanningApi';

import { stashContentPlanForRoute } from '../contentPlanSession';
import { mapApiContentPlanListRow } from '../planApiMappers';
import { ContentPlan } from '../types';
import { PlanNewSeriesDialogV2 } from './PlanNewSeriesDialogV2';

function monthLabel(date: string): string {
  return new Date(date).toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

export function ContentPlanningListView() {
  const router = useRouter();
  const authUser = useAppSelector((s) => s.auth.user) as { activeWorkspaceId?: string | null } | null | undefined;
  const workspaceId = authUser?.activeWorkspaceId ?? null;

  const [plans, setPlans] = React.useState<ContentPlan[]>([]);
  const [listLoading, setListLoading] = React.useState(false);
  const [listError, setListError] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedMonth, setSelectedMonth] = React.useState('all');
  const [selectedStatus, setSelectedStatus] = React.useState('all');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [filterAnchorEl, setFilterAnchorEl] = React.useState<HTMLElement | null>(null);
  const [planMenuAnchorEl, setPlanMenuAnchorEl] = React.useState<HTMLElement | null>(null);
  const [menuPlanId, setMenuPlanId] = React.useState<string | null>(null);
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
    [plans]
  );

  const filteredPlans = React.useMemo(
    () =>
      plans.filter((plan) => {
        const searchMatch = plan.topic.toLowerCase().includes(searchQuery.trim().toLowerCase());
        const monthMatch = selectedMonth === 'all' || monthLabel(plan.createdAt) === selectedMonth;
        const statusMatch = selectedStatus === 'all' || plan.status === selectedStatus;
        return searchMatch && monthMatch && statusMatch;
      }),
    [plans, searchQuery, selectedMonth, selectedStatus]
  );

  const groupedPlans = React.useMemo(
    () =>
      filteredPlans.reduce<Record<string, ContentPlan[]>>((acc, plan) => {
        const groupKey = monthLabel(plan.createdAt);
        acc[groupKey] = [...(acc[groupKey] ?? []), plan];
        return acc;
      }, {}),
    [filteredPlans]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || selectedMonth !== 'all' || selectedStatus !== 'all';

  const handlePlanReady = (plan: ContentPlan) => {
    setDialogOpen(false);
    stashContentPlanForRoute(plan);
    void loadPlans();
    router.push(`/content-planning/${plan.id}`);
  };

  const closePlanMenu = () => {
    setPlanMenuAnchorEl(null);
    setMenuPlanId(null);
  };

  const openDeleteConfirm = () => {
    if (!menuPlanId) return;
    setDeleteConfirmPlanId(menuPlanId);
    setDeleteConfirmOpen(true);
    closePlanMenu();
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
    <Stack spacing={3}>
      {!workspaceId ? (
        <Alert severity="warning" variant="outlined">
          Select a workspace to load and create content plans.
        </Alert>
      ) : null}
      {listError ? (
        <Alert severity="error" variant="outlined" onClose={() => setListError(null)}>
          {listError}
        </Alert>
      ) : null}
      {listLoading ? <LinearProgress /> : null}

      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={2}
        justifyContent="space-between"
        alignItems={{ xs: 'stretch', md: 'center' }}
      >
        <Stack spacing={0.5}>
          <Typography variant="h4" component="h1" fontWeight={600}>
            Content Planning
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Build structured content series and move from ideas to production faster.
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end">
          <TextField
            size="small"
            placeholder="Search plans"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            sx={{ minWidth: { xs: '100%', sm: 260 } }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" color="action" />
                </InputAdornment>
              ),
            }}
          />
          <Button
            variant="outlined"
            startIcon={<FilterListRoundedIcon />}
            onClick={(e) => setFilterAnchorEl(e.currentTarget)}
          >
            Filters
          </Button>
          <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setDialogOpen(true)}>
            Plan New Series
          </Button>
        </Stack>
      </Stack>

      <Popover
        open={Boolean(filterAnchorEl)}
        anchorEl={filterAnchorEl}
        onClose={() => setFilterAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <Stack spacing={2} sx={{ p: 2.5, width: 320 }}>
          <Typography variant="subtitle2" fontWeight={600}>
            Filter Plans
          </Typography>
          <FormControl fullWidth size="small">
            <InputLabel id="month-filter-label">Month</InputLabel>
            <Select
              labelId="month-filter-label"
              label="Month"
              value={selectedMonth}
              onChange={(e: SelectChangeEvent<string>) => setSelectedMonth(e.target.value)}
            >
              {months.map((month) => (
                <MenuItem key={month} value={month}>
                  {month === 'all' ? 'All Months' : month}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl fullWidth size="small">
            <InputLabel id="status-filter-label">Status</InputLabel>
            <Select
              labelId="status-filter-label"
              label="Status"
              value={selectedStatus}
              onChange={(e: SelectChangeEvent<string>) => setSelectedStatus(e.target.value)}
            >
              <MenuItem value="all">All Statuses</MenuItem>
              <MenuItem value="draft">Draft</MenuItem>
              <MenuItem value="in_progress">In Progress</MenuItem>
              <MenuItem value="completed">Completed</MenuItem>
              <MenuItem value="archived">Archived</MenuItem>
            </Select>
          </FormControl>
          <Button
            variant="text"
            onClick={() => {
              setSelectedMonth('all');
              setSelectedStatus('all');
            }}
          >
            Clear Filters
          </Button>
        </Stack>
      </Popover>

      {filteredPlans.length === 0 ? (
        <Box
          sx={{
            border: 1,
            borderColor: 'divider',
            borderRadius: 2,
            p: 4,
            textAlign: 'center',
            bgcolor: 'background.paper',
          }}
        >
          <Typography variant="h6" fontWeight={600}>
            {hasActiveFilters ? 'No plans match your filters' : 'No content plans yet'}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2.5 }}>
            {hasActiveFilters
              ? 'Try adjusting search or filters, or start a new series.'
              : 'Create your first structured series. Completed runs save strategy and post details to your workspace.'}
          </Typography>
          <Button variant="contained" onClick={() => setDialogOpen(true)}>
            Plan Your First Series
          </Button>
        </Box>
      ) : (
        <Stack spacing={2.5}>
          {Object.entries(groupedPlans).map(([group, groupItems]) => (
            <Stack key={group} spacing={1.5}>
              <Stack direction="row" spacing={1} alignItems="center">
                <CalendarMonthRoundedIcon color="action" fontSize="small" />
                <Typography variant="subtitle1" fontWeight={600}>
                  {group}
                </Typography>
              </Stack>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    sm: 'repeat(2, minmax(0, 1fr))',
                    lg: 'repeat(3, minmax(0, 1fr))',
                  },
                  gap: 2,
                }}
              >
                {groupItems.map((plan) => (
                  <Box key={plan.id}>
                    <Card
                      variant="outlined"
                      sx={{
                        height: '100%',
                        borderRadius: 2,
                        borderColor: 'divider',
                        transition: 'all 0.2s ease',
                        overflow: 'hidden',
                        '&:hover': {
                          borderColor: 'primary.main',
                          boxShadow: (theme) => `0 8px 24px ${alpha(theme.palette.primary.main, 0.14)}`,
                          transform: 'translateY(-2px)',
                        },
                        '&:hover .plan-menu-btn': {
                          opacity: 1,
                        },
                      }}
                    >
                      <CardActionArea
                        onClick={() => {
                          stashContentPlanForRoute(plan);
                          router.push(`/content-planning/${plan.id}`);
                        }}
                        sx={{ height: '100%', alignItems: 'stretch' }}
                      >
                        <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, height: '100%', p: 2.5 }}>
                          <Stack direction="row" spacing={1.5} alignItems="flex-start">
                            <Box
                              sx={{
                                width: 48,
                                height: 48,
                                borderRadius: 1.5,
                                bgcolor: (theme) => alpha(theme.palette.primary.main, 0.14),
                                color: 'primary.main',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              <AutoAwesomeRoundedIcon />
                            </Box>
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Typography variant="h6" fontWeight={600}>
                                {plan.topic}
                              </Typography>
                              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.55 }}>
                                {plan.insight}
                              </Typography>
                            </Box>
                            <IconButton
                              size="small"
                              className="plan-menu-btn"
                              sx={{ opacity: 0, transition: 'opacity 0.2s ease', color: 'text.secondary' }}
                              onClick={(event) => {
                                event.stopPropagation();
                                setPlanMenuAnchorEl(event.currentTarget);
                                setMenuPlanId(plan.id);
                              }}
                              disabled={deletingPlanId === plan.id}
                            >
                              <MoreVertRoundedIcon fontSize="small" />
                            </IconButton>
                          </Stack>

                          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                            <Chip
                              size="small"
                              icon={<DescriptionRoundedIcon />}
                              label={`${plan.postCount} posts`}
                              sx={{ bgcolor: 'action.hover', color: 'text.secondary' }}
                            />
                            <Chip
                              size="small"
                              icon={<WorkspacePremiumRoundedIcon />}
                              label={plan.goal}
                              variant="outlined"
                              color="primary"
                              sx={{ bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08) }}
                            />
                            <Chip
                              size="small"
                              icon={<FiberManualRecordRoundedIcon sx={{ fontSize: '0.7rem !important' }} />}
                              label={plan.status.replace('_', ' ')}
                              color={plan.status === 'completed' ? 'success' : plan.status === 'in_progress' ? 'warning' : 'default'}
                            />
                          </Stack>

                          <Divider sx={{ borderColor: 'divider' }} />

                          <Stack direction="row" spacing={1} alignItems="center">
                            <CalendarMonthRoundedIcon sx={{ fontSize: 18 }} color="action" />
                            <Typography variant="body2" color="text.secondary">
                              Created {new Date(plan.createdAt).toLocaleDateString()}
                            </Typography>
                          </Stack>
                        </CardContent>
                      </CardActionArea>
                    </Card>
                  </Box>
                ))}
              </Box>
            </Stack>
          ))}
        </Stack>
      )}

      <Menu
        anchorEl={planMenuAnchorEl}
        open={Boolean(planMenuAnchorEl)}
        onClose={closePlanMenu}
        onClick={(e) => e.stopPropagation()}
      >
        <MenuItem onClick={openDeleteConfirm} sx={{ color: 'error.main' }}>
          Delete
        </MenuItem>
      </Menu>

      <Dialog open={deleteConfirmOpen} onClose={closeDeleteConfirm} fullWidth maxWidth="sm">
        <DialogTitle>Delete this content plan?</DialogTitle>
        <DialogContent>
          <Stack spacing={1.25}>
            <Typography variant="body2" color="text.primary">
              All your data and documents related to this plan will be deleted. This cannot be undone.
            </Typography>
            {deleteConfirmPlanId ? (
              <Typography variant="body2" color="text.secondary">
                Plan: <strong>{plans.find((p) => p.id === deleteConfirmPlanId)?.topic ?? 'Untitled'}</strong>
              </Typography>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={closeDeleteConfirm} disabled={Boolean(deletingPlanId)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => void confirmDeletePlan()}
            disabled={Boolean(deletingPlanId)}
          >
            {deletingPlanId ? 'Deleting…' : 'Delete plan'}
          </Button>
        </DialogActions>
      </Dialog>

      <PlanNewSeriesDialogV2 open={dialogOpen} onClose={() => setDialogOpen(false)} onComplete={handlePlanReady} />
    </Stack>
  );
}
