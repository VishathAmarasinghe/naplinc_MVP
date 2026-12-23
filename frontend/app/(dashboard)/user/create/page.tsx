'use client';

/**
 * Create User Page
 * Form to create a new user using Redux
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { createUser, selectUserLoading, selectUserError } from '@/store/slices/user';
import LayoutWrapper from '../../../layout-wrapper';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { usePathname } from 'next/navigation';
import { getActiveIdsFromPath } from '@/utils/routing';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';
import { CircleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';

export default function CreateUserPage() {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();

  const loading = useAppSelector(selectUserLoading);
  const error = useAppSelector(selectUserError);

  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    role: '',
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const result = await dispatch(createUser(formData));

    if (createUser.fulfilled.match(result)) {
      // Redirect to user list on success
      router.push('/user/list');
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

        <div className="mt-3 bg-card rounded-xl p-6 shadow-sm max-w-150">
          <h2 className="text-xl font-semibold tracking-tight mb-6">Create New User</h2>

          {error && (
            <Alert variant="destructive" className="mb-4">
              <CircleAlertIcon />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit}>
            <Field>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input id="name" name="name" value={formData.name} onChange={handleChange} required />
            </Field>

            <Field>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input
                id="email"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                required
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="role">Role</FieldLabel>
              <Input id="role" name="role" value={formData.role} onChange={handleChange} />
            </Field>

            <div className="flex gap-4 mt-6">
              <Button type="submit" disabled={loading}>
                {loading ? <Spinner className="size-5" /> : null}
                {loading ? 'Creating...' : 'Create User'}
              </Button>
              <Button variant="outline" onClick={() => router.push('/user/list')}>
                Cancel
              </Button>
            </div>
          </form>
        </div>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
