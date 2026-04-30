'use client';

import * as React from 'react';
import AutoFixHighRoundedIcon from '@mui/icons-material/AutoFixHighRounded';
import CreateRoundedIcon from '@mui/icons-material/CreateRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import { mockContentPlans } from '../mockData';
import { ContentPlan, ContentPlanItem } from '../types';

interface PlanDetailViewProps {
  planId: string;
}

function nextStatus(current: ContentPlanItem['status']): ContentPlanItem['status'] {
  if (current === 'idea') return 'writing';
  if (current === 'writing') return 'ready';
  if (current === 'ready') return 'scheduled';
  if (current === 'scheduled') return 'published';
  return 'published';
}

export function PlanDetailView({ planId }: PlanDetailViewProps) {
  const [plan, setPlan] = React.useState<ContentPlan | null>(() => mockContentPlans.find((item) => item.id === planId) ?? null);

  const createdProgress = React.useMemo(() => {
    if (!plan || plan.postCount === 0) return 0;
    const createdCount = plan.items.filter((item) => ['ready', 'scheduled', 'published'].includes(item.status)).length;
    return Math.round((createdCount / plan.postCount) * 100);
  }, [plan]);

  const updateItem = (itemId: string, updater: (item: ContentPlanItem) => ContentPlanItem) => {
    setPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) => (item.id === itemId ? updater(item) : item)),
      };
    });
  };

  if (!plan) {
    return (
      <Alert severity="warning" variant="outlined">
        This plan is not available in frontend mock mode yet.
      </Alert>
    );
  }

  return (
    <Stack spacing={3}>
      <Stack spacing={1}>
        <Typography variant="h4" fontWeight={600}>
          {plan.topic}
        </Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Chip label={plan.goal} color="primary" variant="outlined" />
          <Chip label={`${plan.postCount} total posts`} />
        </Stack>
        {plan.insight && (
          <Alert icon={<AutoFixHighRoundedIcon fontSize="small" />} severity="info" variant="outlined">
            {plan.insight}
          </Alert>
        )}
      </Stack>

      <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2 }}>
        <Stack spacing={1}>
          <Typography variant="subtitle2" color="text.secondary">
            Progress
          </Typography>
          <Typography variant="body2" fontWeight={600}>
            {createdProgress}% complete
          </Typography>
          <LinearProgress variant="determinate" value={createdProgress} />
        </Stack>
      </Box>

      <Stack spacing={1.5}>
        {plan.items.map((item) => (
          <Card key={item.id} variant="outlined">
            <CardContent>
              <Stack spacing={1.25}>
                <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={1}>
                  <Stack spacing={0.5}>
                    <Typography variant="caption" color="text.secondary">
                      {item.dayLabel}
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={600}>
                      {item.title}
                    </Typography>
                  </Stack>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Chip label={item.type} size="small" />
                    <Chip label={item.status} size="small" color="default" variant="outlined" />
                  </Stack>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {item.description}
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<CreateRoundedIcon fontSize="small" />}
                    onClick={() =>
                      updateItem(item.id, (current) => ({
                        ...current,
                        title: `${current.title} (Edited)`,
                      }))
                    }
                  >
                    Edit
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<RefreshRoundedIcon fontSize="small" />}
                    onClick={() =>
                      updateItem(item.id, (current) => ({
                        ...current,
                        description: 'Regenerated idea in frontend mode. Backend endpoint will provide live output.',
                      }))
                    }
                  >
                    Regenerate
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    onClick={() =>
                      updateItem(item.id, (current) => ({
                        ...current,
                        status: nextStatus(current.status),
                      }))
                    }
                  >
                    Create Post
                  </Button>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        ))}
      </Stack>
    </Stack>
  );
}
