import {
  BriefcaseBusiness,
  CalendarCheck2,
  Clock3,
  Languages,
  MapPin,
  Monitor,
  PanelsTopLeft,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  type LucideIcon,
} from 'lucide-react';

/** Shared icon vocabulary for Mentora discovery and mentor surfaces. */
export const mentoraIcons = {
  availability: CalendarCheck2,
  category: BriefcaseBusiness,
  experience: Clock3,
  filters: SlidersHorizontal,
  language: Languages,
  location: MapPin,
  remote: Monitor,
  reset: RotateCcw,
  search: Search,
  sort: Sparkles,
  hybrid: PanelsTopLeft,
  rating: Star,
} satisfies Record<string, LucideIcon>;

export type MentoraIconName = keyof typeof mentoraIcons;

