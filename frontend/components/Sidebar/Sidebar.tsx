'use client';

import Link from 'next/link';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '@/components/ui/sidebar';
import { NaplincLogo } from '@/components/auth/NaplincLogo';
import { getRoutePath } from '@/utils/routing';
import { NavUser } from './NavUser';
import type { AppSidebarProps } from './types';

export function AppSidebar({
  sections,
  activeItemId,
  activeSubItemId,
  onItemClick,
  user,
  onLogout,
}: AppSidebarProps) {
  const handleClick = (itemId: string, subItemId?: string) => (event: React.MouseEvent) => {
    // Let the browser handle "open in new tab" clicks on the real link.
    if (!onItemClick || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onItemClick(itemId, subItemId);
  };

  return (
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader className="px-3 py-3 group-data-[collapsible=icon]:px-2">
        <Link
          href="/app"
          aria-label="Naplinc home"
          className="flex h-8 w-fit items-center gap-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:justify-center"
        >
          <NaplincLogo size={22} />
          <span className="text-base font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
            Naplinc
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        {sections.map((section) => (
          <SidebarGroup key={section.id}>
            <SidebarGroupLabel>{section.title}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {section.items.map((item) => (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      tooltip={item.title}
                      isActive={item.id === activeItemId}
                      onClick={handleClick(item.id)}
                      render={<Link href={getRoutePath(item)} />}
                    >
                      {item.icon}
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                    {item.badge ? <SidebarMenuBadge>{item.badge}</SidebarMenuBadge> : null}
                    {item.subItems?.length ? (
                      <SidebarMenuSub>
                        {item.subItems.map((subItem) => (
                          <SidebarMenuSubItem key={subItem.id}>
                            <SidebarMenuSubButton
                              isActive={subItem.id === activeSubItemId}
                              onClick={handleClick(item.id, subItem.id)}
                              render={<Link href={getRoutePath(item, subItem)} />}
                            >
                              {subItem.icon}
                              <span>{subItem.title}</span>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                      </SidebarMenuSub>
                    ) : null}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <NavUser user={user} onLogout={onLogout} />
      </SidebarFooter>
    </Sidebar>
  );
}
