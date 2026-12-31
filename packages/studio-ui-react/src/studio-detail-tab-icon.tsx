import {
  IconAlertTriangle as AlertTriangle,
  IconTemperature as Temperature,
  IconCalendarMonth as Calendar,
  IconCalendarClock as CalendarClock,
  IconCategory as Category,
  IconDatabase as Database,
  IconEye as Eye,
  IconMapPin as MapPin,
  IconRecycle as Recycle,
  IconRoute as Route,
  IconChartBar as ChartColumn,
  IconFileText as FileText,
  IconHistory as History,
  IconPhoto as Images,
  IconShieldCheck as ShieldCheck,
  IconAdjustmentsHorizontal as SlidersHorizontal,
  IconSpeakerphone as Speakerphone,
} from '@tabler/icons-react';

import { cn } from './utils.js';

export type StudioDetailTabIconName =
  | 'alert'
  | 'temperature'
  | 'basis'
  | 'content'
  | 'settings'
  | 'moderation'
  | 'results'
  | 'history'
  | 'calendar'
  | 'calendarClock'
  | 'category'
  | 'database'
  | 'eye'
  | 'mapPin'
  | 'recycle'
  | 'route'
  | 'speakerphone';

const studioDetailTabIcons = {
  alert: AlertTriangle,
  temperature: Temperature,
  calendar: Calendar,
  calendarClock: CalendarClock,
  category: Category,
  database: Database,
  eye: Eye,
  mapPin: MapPin,
  recycle: Recycle,
  route: Route,
  speakerphone: Speakerphone,
  basis: FileText,
  content: Images,
  settings: SlidersHorizontal,
  moderation: ShieldCheck,
  results: ChartColumn,
  history: History,
} as const satisfies Record<StudioDetailTabIconName, typeof FileText>;

export function StudioDetailTabIcon({
  name,
  className,
}: Readonly<{ name: StudioDetailTabIconName; className?: string }>) {
  const Icon = studioDetailTabIcons[name];

  return <Icon aria-hidden="true" className={cn('h-4 w-4 shrink-0', className)} />;
}
