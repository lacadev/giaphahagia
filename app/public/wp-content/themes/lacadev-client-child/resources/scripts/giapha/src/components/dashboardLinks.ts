import {
  BarChart2,
  BookOpen,
  CalendarDays,
  Database,
  GitMerge,
  Image as ImageIcon,
  LayoutDashboard,
  ListOrdered,
  Network,
  Printer,
  ScrollText,
  Users,
  type LucideIcon
} from 'lucide-react'

import type { TranslationKey } from '@/lib/i18n/messages'

export interface DashboardLink {
  href: string
  icon: LucideIcon
  labelKey: TranslationKey
}

/** Account menu, for every member. */
export const MENU_LINKS: DashboardLink[] = [
  { href: '/dashboard', icon: LayoutDashboard, labelKey: 'dashboard' },
  { href: '/dashboard/members', icon: Network, labelKey: 'familyTree' },
  { href: '/dashboard/family', icon: ScrollText, labelKey: 'familyIntroTitle' },
  {
    href: '/dashboard/lineage/book',
    icon: BookOpen,
    labelKey: 'lineageBookTitle'
  },
  {
    href: '/dashboard/lineage/print',
    icon: Printer,
    labelKey: 'lineagePrintTitle'
  },
  { href: '/dashboard/kinship', icon: GitMerge, labelKey: 'kinship' },
  { href: '/dashboard/stats', icon: BarChart2, labelKey: 'statistics' }
]

/** Account menu, for admins (/dashboard/upgrade omitted per D12). */
export const ADMIN_LINKS: DashboardLink[] = [
  { href: '/dashboard/users', icon: Users, labelKey: 'manageUsers' },
  { href: '/dashboard/lineage', icon: ListOrdered, labelKey: 'lineageOrder' },
  { href: '/dashboard/data', icon: Database, labelKey: 'backupRestore' }
]

/** Pages the search offers: the menu plus the ones reached from the dashboard. */
export const SEARCH_LINKS: DashboardLink[] = [
  ...MENU_LINKS,
  { href: '/dashboard/events', icon: CalendarDays, labelKey: 'eventsTitle' },
  { href: '/dashboard/gallery', icon: ImageIcon, labelKey: 'galleryTitle' }
]
