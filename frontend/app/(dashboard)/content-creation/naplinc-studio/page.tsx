'use client';

import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';

const STUDIO_URL = (process.env.NEXT_PUBLIC_STUDIO_URL || '').trim();

export default function NaplincStudioPage() {
  if (!STUDIO_URL) {
    return (
      <Box sx={{ p: 3 }}>
        <Stack spacing={2}>
          <Typography variant="h5" fontWeight={700}>
            Naplinc Studio
          </Typography>
          <Alert severity="warning">
            `NEXT_PUBLIC_STUDIO_URL` is not configured. Set it to your Excalidraw app URL to load the studio here.
          </Alert>
        </Stack>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Typography variant="h5" fontWeight={700}>
          Naplinc Studio
        </Typography>
        <Typography color="text.secondary">
          Studio now opens directly in a new tab. Use the button below if you opened this page manually.
        </Typography>
        <Button
          variant="contained"
          endIcon={<OpenInNewIcon fontSize="small" />}
          href={STUDIO_URL}
          target="_blank"
          rel="noopener noreferrer"
          sx={{ alignSelf: 'flex-start' }}
        >
          Open Naplinc Studio
        </Button>
        <Alert severity="info">
          No embedded iframe is used on this page.
        </Alert>
      </Stack>
    </Box>
  );
}
