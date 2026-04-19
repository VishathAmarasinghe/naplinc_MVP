'use client';

import { Box, Button, Paper, Typography } from '@mui/material';

interface EmptyStateProps {
  title: string;
  description: string;
  onConnect: () => void;
  buttonText: string;
}

export function EmptyState({ title, description, onConnect, buttonText }: EmptyStateProps) {
  return (
    <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, bgcolor: 'action.hover' }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {description}
      </Typography>
      <Button variant="contained" onClick={onConnect}>
        {buttonText}
      </Button>
    </Paper>
  );
}
