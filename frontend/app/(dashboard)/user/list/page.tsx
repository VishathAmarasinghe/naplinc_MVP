'use client';

/**
 * User List Page
 * Displays a list of all users with Redux state management
 */

import { useEffect } from 'react';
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
import { CircleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

export default function UserListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();

  const users = useAppSelector(selectUsers);
  const loading = useAppSelector(selectUserLoading);
  const error = useAppSelector(selectUserError);

  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);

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

        <div className="mt-3 bg-card rounded-xl p-6 shadow-sm">
          <div className="flex justify-between mb-6">
            <h2 className="text-xl font-semibold tracking-tight">Users List</h2>
            <Button onClick={handleCreateUser}>Create User</Button>
          </div>

          {error && (
            <Alert variant="destructive" className="mb-4">
              <CircleAlertIcon />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {loading ? (
            <div className="flex justify-center p-8">
              <Spinner className="size-8" />
            </div>
          ) : users.length === 0 ? (
            <p className="text-sm text-muted-foreground">No users found. Create your first user!</p>
          ) : (
            <div>
              {users.map((user) => (
                <div
                  className="p-4 mb-4 border rounded-lg flex justify-between items-center"
                  key={user.id}
                >
                  <div>
                    <h6 className="text-lg font-semibold tracking-tight">{user.name}</h6>
                    <p className="text-sm text-muted-foreground">{user.email}</p>
                    {user.role && (
                      <span className="text-xs text-muted-foreground">Role: {user.role}</span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => handleViewUser(user.id)}>
                      View
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleDeleteUser(user.id)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
