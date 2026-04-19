'use client';

import {
  Dashboard as DashboardIcon,
  ShoppingBag as ShoppingBagIcon,
  TrendingUp as TrendingUpIcon,
  AccountBalance as AccountBalanceIcon,
  FlightTakeoff as FlightTakeoffIcon,
  Description as DescriptionIcon,
  PlayCircle as PlayCircleIcon,
  Person as PersonIcon,
  Checkroom as CheckroomIcon,
  ShoppingCart as ShoppingCartIcon,
  Receipt as ReceiptIcon,
  Article as ArticleIcon,
  Work as WorkIcon,
  Flag as FlagIcon,
  Folder as FolderIcon,
  Mail as MailIcon,
  Chat as ChatIcon,
  CalendarToday as CalendarTodayIcon,
  AccountCircle as AccountCircleIcon,
  CreditCard as CreditCardIcon,
  List as ListIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Settings as SettingsIcon,
} from '@mui/icons-material';
import { MenuSection } from './types';

export const sampleMenuData: MenuSection[] = [
  {
    id: 'overview',
    title: 'OVERVIEW',
    items: [
      {
        id: 'app',
        title: 'App',
        icon: <DashboardIcon />,
        path: '/app',
      },
      {
        id: 'ecommerce',
        title: 'Ecommerce',
        icon: <ShoppingBagIcon />,
        path: '/ecommerce',
      },
      {
        id: 'analytics',
        title: 'Analytics',
        icon: <TrendingUpIcon />,
        path: '/analytics',
      },
      {
        id: 'banking',
        title: 'Banking',
        icon: <AccountBalanceIcon />,
        path: '/banking',
      },
      {
        id: 'booking',
        title: 'Booking',
        icon: <FlightTakeoffIcon />,
        path: '/booking',
      },
      {
        id: 'file',
        title: 'File',
        icon: <DescriptionIcon />,
        path: '/file',
      },
      {
        id: 'course',
        title: 'Course',
        icon: <PlayCircleIcon />,
        path: '/course',
      },
      {
        id: 'settings',
        title: 'Settings',
        icon: <SettingsIcon />,
        path: '/settings',
        matchChildPaths: true,
      },
    ],
  },
  {
    id: 'management',
    title: 'MANAGEMENT',
    items: [
      {
        id: 'user',
        title: 'User',
        icon: <PersonIcon />,
        path: '/user',
        subItems: [
          {
            id: 'profile',
            title: 'Profile',
            path: '/user/profile',
          },
          {
            id: 'cards',
            title: 'Cards',
            path: '/user/cards',
          },
          {
            id: 'list',
            title: 'List',
            path: '/user/list',
          },
          {
            id: 'create',
            title: 'Create',
            path: '/user/create',
          },
          {
            id: 'edit',
            title: 'Edit',
            path: '/user/edit',
          },
          {
            id: 'account',
            title: 'Account',
            path: '/user/account',
          },
        ],
      },
      {
        id: 'product',
        title: 'Product',
        icon: <CheckroomIcon />,
        path: '/product',
        subItems: [
          {
            id: 'product-list',
            title: 'List',
            path: '/product/list',
          },
          {
            id: 'product-create',
            title: 'Create',
            path: '/product/create',
          },
        ],
      },
      {
        id: 'order',
        title: 'Order',
        icon: <ShoppingCartIcon />,
        path: '/order',
        subItems: [
          {
            id: 'order-list',
            title: 'List',
            path: '/order/list',
          },
        ],
      },
      {
        id: 'invoice',
        title: 'Invoice',
        icon: <ReceiptIcon />,
        path: '/invoice',
        subItems: [
          {
            id: 'invoice-list',
            title: 'List',
            path: '/invoice/list',
          },
        ],
      },
      {
        id: 'blog',
        title: 'Blog',
        icon: <ArticleIcon />,
        path: '/blog',
        subItems: [
          {
            id: 'blog-list',
            title: 'List',
            path: '/blog/list',
          },
        ],
      },
      {
        id: 'job',
        title: 'Job',
        icon: <WorkIcon />,
        path: '/job',
        subItems: [
          {
            id: 'job-list',
            title: 'List',
            path: '/job/list',
          },
        ],
      },
      {
        id: 'tour',
        title: 'Tour',
        icon: <FlagIcon />,
        path: '/tour',
        subItems: [
          {
            id: 'tour-list',
            title: 'List',
            path: '/tour/list',
          },
        ],
      },
      {
        id: 'file-manager',
        title: 'File manager',
        icon: <FolderIcon />,
        path: '/file-manager',
      },
      {
        id: 'mail',
        title: 'Mail',
        icon: <MailIcon />,
        path: '/mail',
        badge: 32,
        badgeColor: 'warning',
      },
      {
        id: 'chat',
        title: 'Chat',
        icon: <ChatIcon />,
        path: '/chat',
      },
      {
        id: 'calendar',
        title: 'Calendar',
        icon: <CalendarTodayIcon />,
        path: '/calendar',
      },
    ],
  },
];

