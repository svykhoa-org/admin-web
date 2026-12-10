import type { ReactNode } from 'react'
import {
  DashboardOutlined,
  FolderOpenOutlined,
  FileTextOutlined,
  SafetyCertificateOutlined,
  ShoppingOutlined,
  TransactionOutlined,
  TeamOutlined,
  PlaySquareOutlined,
  TagsOutlined,
  AppstoreOutlined,
  OrderedListOutlined,
  VideoCameraOutlined,
  FormatPainterOutlined,
  MessageOutlined,
  FileSearchOutlined,
  IdcardOutlined,
  ReadOutlined,
  NotificationOutlined,
} from '@ant-design/icons'

export enum ItemType {
  LINK,
  GROUP,
}

export type SideMenuLink = {
  type: ItemType.LINK
  key: string
  icon: ReactNode
  label: string
}

export type SideMenuGroup = {
  type: ItemType.GROUP
  key: string
  label: string
  children: SideMenuLink[]
}

export type SideMenuEntry = SideMenuLink | SideMenuGroup

export const sideMenuConfig: SideMenuEntry[] = [
  {
    type: ItemType.LINK,
    key: '/',
    icon: <DashboardOutlined />,
    label: 'Dashboard',
  },
  {
    type: ItemType.GROUP,
    key: 'GROUP_USER',
    label: 'Quản lý người dùng',
    children: [
      {
        type: ItemType.LINK,
        key: '/users',
        icon: <TeamOutlined />,
        label: 'Người dùng',
      },
      {
        type: ItemType.LINK,
        key: '/verifications',
        icon: <IdcardOutlined />,
        label: 'Xác minh bác sĩ',
      },
    ],
  },
  {
    type: ItemType.GROUP,
    key: 'GROUP_COURSE',
    label: 'Quản lý khoá học',
    children: [
      {
        type: ItemType.LINK,
        key: '/courses',
        icon: <PlaySquareOutlined />,
        label: 'Khoá học',
      },
      {
        type: ItemType.LINK,
        key: '/course-categories',
        icon: <AppstoreOutlined />,
        label: 'Danh mục khoá học',
      },
      {
        type: ItemType.LINK,
        key: '/course-tags',
        icon: <TagsOutlined />,
        label: 'Tag khoá học',
      },
      {
        type: ItemType.LINK,
        key: '/enrollments',
        icon: <OrderedListOutlined />,
        label: 'Đăng ký khoá học',
      },
      {
        type: ItemType.LINK,
        key: '/certificates',
        icon: <SafetyCertificateOutlined />,
        label: 'Chứng chỉ',
      },
    ],
  },
  {
    type: ItemType.GROUP,
    key: 'GROUP_VIDEO',
    label: 'Quản lý video',
    children: [
      {
        type: ItemType.LINK,
        key: '/videos',
        icon: <VideoCameraOutlined />,
        label: 'Kho Video',
      },
    ],
  },
  {
    type: ItemType.GROUP,
    key: 'GROUP_ARTICLE',
    label: 'Quản lý bài viết',
    children: [
      {
        type: ItemType.LINK,
        key: '/articles',
        icon: <ReadOutlined />,
        label: 'Bài viết',
      },
      {
        type: ItemType.LINK,
        key: '/article-categories',
        icon: <TagsOutlined />,
        label: 'Chuyên mục bài viết',
      },
    ],
  },
  {
    type: ItemType.GROUP,
    key: 'GROUP_BULLETIN',
    label: 'Quản lý văn bản pháp luật',
    children: [
      {
        type: ItemType.LINK,
        key: '/bulletins',
        icon: <NotificationOutlined />,
        label: 'Văn bản pháp luật',
      },
      {
        type: ItemType.LINK,
        key: '/bulletin-categories',
        icon: <TagsOutlined />,
        label: 'Chuyên mục văn bản',
      },
    ],
  },
  {
    type: ItemType.GROUP,
    key: 'GROUP_DOCUMENT',
    label: 'Quản lý tài liệu',
    children: [
      {
        type: ItemType.LINK,
        key: '/documents',
        icon: <FileTextOutlined />,
        label: 'Tài liệu',
      },
      {
        type: ItemType.LINK,
        key: '/document-classify',
        icon: <FolderOpenOutlined />,
        label: 'Loại tài liệu',
      },
      {
        type: ItemType.LINK,
        key: '/document-licenses',
        icon: <SafetyCertificateOutlined />,
        label: 'License tài liệu',
      },
      {
        type: ItemType.LINK,
        key: '/document-licenses/trace',
        icon: <FileSearchOutlined />,
        label: 'Truy vết tài liệu',
      },
    ],
  },
  {
    type: ItemType.GROUP,
    key: 'GROUP_ORDER',
    label: 'Quản lý đơn hàng',
    children: [
      {
        type: ItemType.LINK,
        key: '/orders',
        icon: <ShoppingOutlined />,
        label: 'Đơn hàng',
      },
      {
        type: ItemType.LINK,
        key: '/payment-transactions',
        icon: <TransactionOutlined />,
        label: 'Giao dịch cần kiểm tra',
      },
    ],
  },
  {
    type: ItemType.GROUP,
    key: 'GROUP_FORUM',
    label: 'Quản lý diễn đàn',
    children: [
      {
        type: ItemType.LINK,
        key: '/forum/structure',
        icon: <AppstoreOutlined />,
        label: 'Cấu trúc diễn đàn',
      },
      {
        type: ItemType.LINK,
        key: '/forum/prefix-tags',
        icon: <FormatPainterOutlined />,
        label: 'Prefix Tag',
      },
      {
        type: ItemType.LINK,
        key: '/forum/threads',
        icon: <MessageOutlined />,
        label: 'Bài viết',
      },
    ],
  },
]
