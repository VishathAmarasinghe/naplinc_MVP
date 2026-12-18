'use client';

/**
 * User List Page
 * Displays a list of all users with Redux state management
 */

import { useEffect } from 'react';
import { Box, Typography, CircularProgress, Alert, Button } from '@mui/material';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  fetchUsers,
  deleteUser,
  selectUsers,
  selectUserLoading,
  selectUserError,
} from '@/store/slices/user';
import LayoutWrapper from '../../../layout-wrapper';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { usePathname } from 'next/navigation';
import { getActiveIdsFromPath } from '@/utils/routing';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';
import { dashboardContentBelowHeaderSx } from '@/constants/layout';

export default function UserListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  
  const users = useAppSelector(selectUsers);
  const loading = useAppSelector(selectUserLoading);
  const error = useAppSelector(selectUserError);

  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(
    sampleMenuData,
    pathname
  );

  useEffect(() => {
    // Fetch users when component mounts
    dispatch(fetchUsers());
  }, [dispatch]);

  const handleCreateUser = () => {
    router.push('/user/create');
  };

  const handleViewUser = (id: string) => {
    router.push(`/user/${id}`);
  };

  const handleDeleteUser = async (id: string) => {
    if (confirm('Are you sure you want to delete this user?')) {
      await dispatch(deleteUser(id));
      // Refresh the list after deletion
      dispatch(fetchUsers());
    }
  };

  return (
    <LayoutWrapper>
      <DashboardPageBox>
        <ContentHeader
          sections={sampleMenuData}
          activeItemId={activeItemId}
          activeSubItemId={activeSubItemId}
          homeLabel="Home"
          homePath="/"
        />

        <Box
          sx={{
            ...dashboardContentBelowHeaderSx,
            backgroundColor: 'background.paper',
            borderRadius: 2,
            p: 3,
            boxShadow: 1,
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
            <Typography variant="h5" component="h2">
              Users List
            </Typography>
            <Button variant="contained" onClick={handleCreateUser}>
              Create User
            </Button>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
              <CircularProgress />
            </Box>
          ) : users.length === 0 ? (
            <Typography variant="body1" color="text.secondary">
              No users found. Create your first user!
            </Typography>
          ) : (
            <Box>
              {users.map((user) => (
                <Box
                  key={user.id}
                  sx={{
                    p: 2,
                    mb: 2,
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 1,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Box>
                    <Typography variant="h6">{user.name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {user.email}
                    </Typography>
                    {user.role && (
                      <Typography variant="caption" color="text.secondary">
                        Role: {user.role}
                      </Typography>
                    )}
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Button
                      variant="outlined"
                      size="small"
                      onClick={() => handleViewUser(user.id)}
                    >
                      View
                    </Button>
                    <Button
                      variant="outlined"
                      color="error"
                      size="small"
                      onClick={() => handleDeleteUser(user.id)}
                    >
                      Delete
                    </Button>
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </Box>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}

