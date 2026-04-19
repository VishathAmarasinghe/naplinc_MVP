'use client';

import { useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import { Box, Button, Divider, Stack, Typography } from '@mui/material';
import { AccountCard } from './AccountCard';
import { EmptyState } from './EmptyState';

interface ConnectedAccount {
  id: string;
  name: string;
  headline: string;
  avatarUrl: string;
  type: 'personal' | 'page';
}

export function ConnectedAccounts() {
  const [personalAccounts, setPersonalAccounts] = useState<ConnectedAccount[]>([
    {
      id: '1',
      name: 'John Doe',
      headline: 'SaaS Founder | AI Enthusiast',
      avatarUrl: 'https://i.pravatar.cc/150?u=john',
      type: 'personal',
    },
  ]);

  const [companyPages, setCompanyPages] = useState<ConnectedAccount[]>([
    {
      id: '2',
      name: 'Naplinc AI',
      headline: 'Software Development • 11-50 employees',
      avatarUrl: 'https://i.pravatar.cc/150?u=naplinc',
      type: 'page',
    },
  ]);

  const handleConnectPersonal = () => {
    // OAuth flow when available
  };

  const handleConnectPage = () => {
    // OAuth flow when available
  };

  const handleRemove = (id: string, type: 'personal' | 'page') => {
    if (type === 'personal') {
      setPersonalAccounts((prev) => prev.filter((acc) => acc.id !== id));
    } else {
      setCompanyPages((prev) => prev.filter((acc) => acc.id !== id));
    }
  };

  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
        Connected Accounts
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Manage LinkedIn personal profiles and company pages. Connect accounts to streamline content distribution.
      </Typography>

      <Stack spacing={2} sx={{ mb: 3 }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          alignItems={{ xs: 'stretch', sm: 'center' }}
          justifyContent="space-between"
          gap={1.5}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            LinkedIn Personal Profiles
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleConnectPersonal} sx={{ flexShrink: 0 }}>
            Connect Profile
          </Button>
        </Stack>

        {personalAccounts.length > 0 ? (
          <Stack spacing={1.5}>
            {personalAccounts.map((acc) => (
              <AccountCard
                key={acc.id}
                name={acc.name}
                headline={acc.headline}
                avatarUrl={acc.avatarUrl}
                onRemove={() => handleRemove(acc.id, 'personal')}
                onReconnect={() => {}}
              />
            ))}
          </Stack>
        ) : (
          <EmptyState
            title="No Personal Profiles Connected"
            description="Connect your LinkedIn profile to generate content that matches your voice."
            buttonText="Connect Profile"
            onConnect={handleConnectPersonal}
          />
        )}
      </Stack>

      <Divider sx={{ my: 3 }} />

      <Stack spacing={2}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          alignItems={{ xs: 'stretch', sm: 'center' }}
          justifyContent="space-between"
          gap={1.5}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            LinkedIn Company Pages
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleConnectPage} sx={{ flexShrink: 0 }}>
            Connect Page
          </Button>
        </Stack>

        {companyPages.length > 0 ? (
          <Stack spacing={1.5}>
            {companyPages.map((acc) => (
              <AccountCard
                key={acc.id}
                name={acc.name}
                headline={acc.headline}
                avatarUrl={acc.avatarUrl}
                onRemove={() => handleRemove(acc.id, 'page')}
                onReconnect={() => {}}
              />
            ))}
          </Stack>
        ) : (
          <EmptyState
            title="No Company Pages Connected"
            description="Connect a company page to coordinate publishing and analytics for your organization."
            buttonText="Connect Company Page"
            onConnect={handleConnectPage}
          />
        )}
      </Stack>
    </Box>
  );
}
