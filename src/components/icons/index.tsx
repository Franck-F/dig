import {
  ArrowLeft as ArrowLeftPrimitive,
  ArrowRight as ArrowRightPrimitive,
  ArrowUpRight as ArrowUpRightPrimitive,
  BadgeCheck as BadgeCheckPrimitive,
  Bell as BellPrimitive,
  BellOff as BellOffPrimitive,
  Bold as BoldPrimitive,
  Bookmark as BookmarkPrimitive,
  BookmarkCheck as BookmarkCheckPrimitive,
  BookOpen as BookOpenPrimitive,
  BookOpenCheck as BookOpenCheckPrimitive,
  BookOpenText as BookOpenTextPrimitive,
  BriefcaseBusiness as BriefcaseBusinessPrimitive,
  CalendarCheck2 as CalendarCheck2Primitive,
  CalendarDays as CalendarDaysPrimitive,
  CalendarPlus as CalendarPlusPrimitive,
  Camera as CameraPrimitive,
  Check as CheckPrimitive,
  CheckCircle2 as CheckCircle2Primitive,
  ChartNoAxesCombined as ChartNoAxesCombinedPrimitive,
  ChevronDown as ChevronDownPrimitive,
  ChevronLeft as ChevronLeftPrimitive,
  ChevronRight as ChevronRightPrimitive,
  CircleHelp as CircleHelpPrimitive,
  Clock3 as Clock3Primitive,
  Compass as CompassPrimitive,
  FileText as FileTextPrimitive,
  Filter as FilterPrimitive,
  Flag as FlagPrimitive,
  ExternalLink as ExternalLinkPrimitive,
  GraduationCap as GraduationCapPrimitive,
  Heart as HeartPrimitive,
  Hash as HashPrimitive,
  Home as HomePrimitive,
  Inbox as InboxPrimitive,
  Italic as ItalicPrimitive,
  Languages as LanguagesPrimitive,
  LifeBuoy as LifeBuoyPrimitive,
  List as ListPrimitive,
  ListOrdered as ListOrderedPrimitive,
  LockKeyhole as LockKeyholePrimitive,
  LogOut as LogOutPrimitive,
  Mail as MailPrimitive,
  MapPin as MapPinPrimitive,
  Megaphone as MegaphonePrimitive,
  MessageCircle as MessageCirclePrimitive,
  MessageSquareText as MessageSquareTextPrimitive,
  MessagesSquare as MessagesSquarePrimitive,
  Menu as MenuPrimitive,
  Mic as MicPrimitive,
  Monitor as MonitorPrimitive,
  Moon as MoonPrimitive,
  NotebookPen as NotebookPenPrimitive,
  Palette as PalettePrimitive,
  PanelsTopLeft as PanelsTopLeftPrimitive,
  Pencil as PencilPrimitive,
  Plus as PlusPrimitive,
  RotateCcw as RotateCcwPrimitive,
  Rocket as RocketPrimitive,
  Save as SavePrimitive,
  Search as SearchPrimitive,
  Settings as SettingsPrimitive,
  Shield as ShieldPrimitive,
  ShieldCheck as ShieldCheckPrimitive,
  Shuffle as ShufflePrimitive,
  SlidersHorizontal as SlidersHorizontalPrimitive,
  Sparkles as SparklesPrimitive,
  Star as StarPrimitive,
  Sun as SunPrimitive,
  Target as TargetPrimitive,
  Trash2 as Trash2Primitive,
  Trophy as TrophyPrimitive,
  UserRound as UserRoundPrimitive,
  UsersRound as UsersRoundPrimitive,
  Eye as EyePrimitive,
  EyeOff as EyeOffPrimitive,
  Video as VideoPrimitive,
  Wrench as WrenchPrimitive,
  XCircle as XCirclePrimitive,
  Zap as ZapPrimitive,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentProps } from 'react';
export type { LucideIcon } from 'lucide-react';

/** Shared icon entry point. Keep app imports here so icon choices and defaults stay consistent. */
export type IconProps = Omit<ComponentProps<LucideIcon>, 'size'> & { size?: number | string };

function namedIcon(Icon: LucideIcon) {
  return function ProductIcon({ size = 16, strokeWidth = 1.8, ...props }: IconProps) {
    return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" {...props} />;
  };
}

const iconComponents = {
  ArrowLeft: ArrowLeftPrimitive,
  ArrowRight: ArrowRightPrimitive,
  ArrowUpRight: ArrowUpRightPrimitive,
  BadgeCheck: BadgeCheckPrimitive,
  Bell: BellPrimitive,
  BellOff: BellOffPrimitive,
  Bold: BoldPrimitive,
  Bookmark: BookmarkPrimitive,
  BookmarkCheck: BookmarkCheckPrimitive,
  BookOpen: BookOpenPrimitive,
  BookOpenCheck: BookOpenCheckPrimitive,
  BookOpenText: BookOpenTextPrimitive,
  BriefcaseBusiness: BriefcaseBusinessPrimitive,
  CalendarCheck2: CalendarCheck2Primitive,
  CalendarDays: CalendarDaysPrimitive,
  CalendarPlus: CalendarPlusPrimitive,
  Camera: CameraPrimitive,
  Check: CheckPrimitive,
  CheckCircle2: CheckCircle2Primitive,
  ChartNoAxesCombined: ChartNoAxesCombinedPrimitive,
  ChevronDown: ChevronDownPrimitive,
  ChevronLeft: ChevronLeftPrimitive,
  ChevronRight: ChevronRightPrimitive,
  CircleHelp: CircleHelpPrimitive,
  Clock3: Clock3Primitive,
  Compass: CompassPrimitive,
  FileText: FileTextPrimitive,
  Filter: FilterPrimitive,
  Flag: FlagPrimitive,
  ExternalLink: ExternalLinkPrimitive,
  Eye: EyePrimitive,
  EyeOff: EyeOffPrimitive,
  GraduationCap: GraduationCapPrimitive,
  Heart: HeartPrimitive,
  Hash: HashPrimitive,
  Home: HomePrimitive,
  Inbox: InboxPrimitive,
  Italic: ItalicPrimitive,
  Languages: LanguagesPrimitive,
  LifeBuoy: LifeBuoyPrimitive,
  List: ListPrimitive,
  ListOrdered: ListOrderedPrimitive,
  LockKeyhole: LockKeyholePrimitive,
  LogOut: LogOutPrimitive,
  Mail: MailPrimitive,
  MapPin: MapPinPrimitive,
  Megaphone: MegaphonePrimitive,
  MessageCircle: MessageCirclePrimitive,
  MessageSquareText: MessageSquareTextPrimitive,
  MessagesSquare: MessagesSquarePrimitive,
  Menu: MenuPrimitive,
  Mic: MicPrimitive,
  Monitor: MonitorPrimitive,
  Moon: MoonPrimitive,
  NotebookPen: NotebookPenPrimitive,
  Palette: PalettePrimitive,
  PanelsTopLeft: PanelsTopLeftPrimitive,
  Pencil: PencilPrimitive,
  Plus: PlusPrimitive,
  RotateCcw: RotateCcwPrimitive,
  Rocket: RocketPrimitive,
  Save: SavePrimitive,
  Search: SearchPrimitive,
  Settings: SettingsPrimitive,
  Shield: ShieldPrimitive,
  ShieldCheck: ShieldCheckPrimitive,
  Shuffle: ShufflePrimitive,
  SlidersHorizontal: SlidersHorizontalPrimitive,
  Sparkles: SparklesPrimitive,
  Star: StarPrimitive,
  Sun: SunPrimitive,
  Target: TargetPrimitive,
  Trash2: Trash2Primitive,
  Trophy: TrophyPrimitive,
  UserRound: UserRoundPrimitive,
  UsersRound: UsersRoundPrimitive,
  Video: VideoPrimitive,
  Wrench: WrenchPrimitive,
  XCircle: XCirclePrimitive,
  Zap: ZapPrimitive,
} satisfies Record<string, LucideIcon>;

// Named product components are the only public exports; raw package exports stay private.
export const ArrowLeft = namedIcon(iconComponents.ArrowLeft);
export const ArrowRight = namedIcon(iconComponents.ArrowRight);
export const ArrowUpRight = namedIcon(iconComponents.ArrowUpRight);
export const BadgeCheck = namedIcon(iconComponents.BadgeCheck);
export const Bell = namedIcon(iconComponents.Bell);
export const BellOff = namedIcon(iconComponents.BellOff);
export const Bold = namedIcon(iconComponents.Bold);
export const Bookmark = namedIcon(iconComponents.Bookmark);
export const BookmarkCheck = namedIcon(iconComponents.BookmarkCheck);
export const BookOpen = namedIcon(iconComponents.BookOpen);
export const BookOpenCheck = namedIcon(iconComponents.BookOpenCheck);
export const BookOpenText = namedIcon(iconComponents.BookOpenText);
export const BriefcaseBusiness = namedIcon(iconComponents.BriefcaseBusiness);
export const CalendarCheck2 = namedIcon(iconComponents.CalendarCheck2);
export const CalendarDays = namedIcon(iconComponents.CalendarDays);
export const CalendarPlus = namedIcon(iconComponents.CalendarPlus);
export const Camera = namedIcon(iconComponents.Camera);
export const Check = namedIcon(iconComponents.Check);
export const CheckCircle2 = namedIcon(iconComponents.CheckCircle2);
export const ChevronDown = namedIcon(iconComponents.ChevronDown);
export const ChevronLeft = namedIcon(iconComponents.ChevronLeft);
export const ChevronRight = namedIcon(iconComponents.ChevronRight);
export const CircleHelp = namedIcon(iconComponents.CircleHelp);
export const Clock3 = namedIcon(iconComponents.Clock3);
export const Compass = namedIcon(iconComponents.Compass);
export const ChartNoAxesCombined = namedIcon(iconComponents.ChartNoAxesCombined);
export const ExternalLink = namedIcon(iconComponents.ExternalLink);
export const Eye = namedIcon(iconComponents.Eye);
export const EyeOff = namedIcon(iconComponents.EyeOff);
export const FileText = namedIcon(iconComponents.FileText);
export const Filter = namedIcon(iconComponents.Filter);
export const Flag = namedIcon(iconComponents.Flag);
export const GraduationCap = namedIcon(iconComponents.GraduationCap);
export const Heart = namedIcon(iconComponents.Heart);
export const Inbox = namedIcon(iconComponents.Inbox);
export const Italic = namedIcon(iconComponents.Italic);
export const LifeBuoy = namedIcon(iconComponents.LifeBuoy);
export const List = namedIcon(iconComponents.List);
export const ListOrdered = namedIcon(iconComponents.ListOrdered);
export const LockKeyhole = namedIcon(iconComponents.LockKeyhole);
export const LogOut = namedIcon(iconComponents.LogOut);
export const Mail = namedIcon(iconComponents.Mail);
export const Languages = namedIcon(iconComponents.Languages);
export const MapPin = namedIcon(iconComponents.MapPin);
export const Megaphone = namedIcon(iconComponents.Megaphone);
export const MessageCircle = namedIcon(iconComponents.MessageCircle);
export const MessageSquareText = namedIcon(iconComponents.MessageSquareText);
export const MessagesSquare = namedIcon(iconComponents.MessagesSquare);
export const Menu = namedIcon(iconComponents.Menu);
export const Monitor = namedIcon(iconComponents.Monitor);
export const NotebookPen = namedIcon(iconComponents.NotebookPen);
export const Palette = namedIcon(iconComponents.Palette);
export const PanelsTopLeft = namedIcon(iconComponents.PanelsTopLeft);
export const Pencil = namedIcon(iconComponents.Pencil);
export const Plus = namedIcon(iconComponents.Plus);
export const RotateCcw = namedIcon(iconComponents.RotateCcw);
export const Rocket = namedIcon(iconComponents.Rocket);
export const Save = namedIcon(iconComponents.Save);
export const Search = namedIcon(iconComponents.Search);
export const ShieldCheck = namedIcon(iconComponents.ShieldCheck);
export const Settings = namedIcon(iconComponents.Settings);
export const Shield = namedIcon(iconComponents.Shield);
export const Shuffle = namedIcon(iconComponents.Shuffle);
export const SlidersHorizontal = namedIcon(iconComponents.SlidersHorizontal);
export const Star = namedIcon(iconComponents.Star);
export const Target = namedIcon(iconComponents.Target);
export const Trash2 = namedIcon(iconComponents.Trash2);
export const Trophy = namedIcon(iconComponents.Trophy);
export const UserRound = namedIcon(iconComponents.UserRound);
export const Video = namedIcon(iconComponents.Video);
export const Wrench = namedIcon(iconComponents.Wrench);
export const XCircle = namedIcon(iconComponents.XCircle);
export const UsersRound = namedIcon(iconComponents.UsersRound);
export const Sparkles = namedIcon(iconComponents.Sparkles);

/** Canonical icon registry for navigation and shared UI. */
export const APP_SHELL_ICONS = {
  back: iconComponents.ArrowLeft,
  badge: iconComponents.BadgeCheck,
  bell: iconComponents.Bell,
  bookmark: iconComponents.Bookmark,
  book: iconComponents.BookOpen,
  briefcase: iconComponents.BriefcaseBusiness,
  calendar: iconComponents.CalendarDays,
  calendarCheck: iconComponents.CalendarCheck2,
  check: iconComponents.Check,
  chart: iconComponents.ChartNoAxesCombined,
  clock: iconComponents.Clock3,
  compass: iconComponents.Compass,
  file: iconComponents.FileText,
  flag: iconComponents.Flag,
  graduation: iconComponents.GraduationCap,
  hash: iconComponents.Hash,
  heart: iconComponents.Heart,
  home: iconComponents.Home,
  languages: iconComponents.Languages,
  location: iconComponents.MapPin,
  logout: iconComponents.LogOut,
  megaphone: iconComponents.Megaphone,
  message: iconComponents.MessageCircle,
  messages: iconComponents.MessagesSquare,
  menu: iconComponents.Menu,
  monitor: iconComponents.Monitor,
  moon: iconComponents.Moon,
  palette: iconComponents.Palette,
  refresh: iconComponents.RotateCcw,
  rocket: iconComponents.Rocket,
  search: iconComponents.Search,
  settings: iconComponents.Settings,
  shield: iconComponents.Shield,
  shuffle: iconComponents.Shuffle,
  sliders: iconComponents.SlidersHorizontal,
  sparkles: iconComponents.Sparkles,
  star: iconComponents.Star,
  sun: iconComponents.Sun,
  target: iconComponents.Target,
  trophy: iconComponents.Trophy,
  user: iconComponents.UserRound,
  users: iconComponents.UsersRound,
  zap: iconComponents.Zap,
  camera: iconComponents.Camera,
  mic: iconComponents.Mic,
  arrowRight: iconComponents.ArrowRight,
  chevronRight: iconComponents.ChevronRight,
} as const satisfies Record<string, LucideIcon>;

export type AppShellIconName = keyof typeof APP_SHELL_ICONS;
export type AppShellIconProps = Omit<IconProps, 'name'> & { name: AppShellIconName };

export function AppShellIcon({ name, size = 17, strokeWidth = 1.8, ...props }: AppShellIconProps) {
  const Icon = APP_SHELL_ICONS[name];
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" {...props} />;
}

export const AppIcon = AppShellIcon;
export const APP_ICONS = APP_SHELL_ICONS;
export type AppIconName = AppShellIconName;

// Stable legacy aliases keep existing call sites on the shared component defaults.
export const CalendarIcon = namedIcon(iconComponents.CalendarDays);
export const MapPinIcon = namedIcon(iconComponents.MapPin);
export const ArrowLeftIcon = namedIcon(iconComponents.ArrowLeft);
export const ArrowRightIcon = namedIcon(iconComponents.ArrowRight);
export const ChevronRightIcon = namedIcon(iconComponents.ChevronRight);
export const HomeIcon = namedIcon(iconComponents.Home);
export const CameraIcon = namedIcon(iconComponents.Camera);
export const UsersIcon = namedIcon(iconComponents.UsersRound);
export const MicIcon = namedIcon(iconComponents.Mic);
export const HandshakeIcon = namedIcon(iconComponents.UsersRound);
export const MegaphoneIcon = namedIcon(iconComponents.Megaphone);
export const MessageCircleIcon = namedIcon(iconComponents.MessageCircle);
export const RocketIcon = namedIcon(iconComponents.Rocket);
export const PaletteIcon = namedIcon(iconComponents.Palette);
export const BriefcaseIcon = namedIcon(iconComponents.BriefcaseBusiness);
export const ZapIcon = namedIcon(iconComponents.Zap);
export const HashIcon = namedIcon(iconComponents.Hash);
