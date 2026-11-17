import * as Ph from "@phosphor-icons/react";
import type { ComponentType } from "react";

/**
 * Wrapper único dos ícones. Portado de `design-system/Icon.jsx` do
 * protótipo do time do financeiro — o mapa de aliases desacopla as telas
 * dos nomes exatos do Phosphor: se a biblioteca mudar, muda só aqui.
 */
const MAPA = {
  house: Ph.House,
  receipt: Ph.Receipt,
  "chart-line": Ph.ChartLine,
  "file-text": Ph.FileText,
  folder: Ph.FolderOpen,
  "clipboard-text": Ph.ClipboardText,
  users: Ph.Users,
  "shield-check": Ph.ShieldCheck,
  search: Ph.MagnifyingGlass,
  bell: Ph.Bell,
  "chevron-right": Ph.CaretRight,
  "chevron-up": Ph.CaretUp,
  "chevron-down": Ph.CaretDown,
  "chevron-left": Ph.CaretLeft,
  "arrow-left": Ph.ArrowLeft,
  x: Ph.X,
  trash: Ph.Trash,
  filter: Ph.Funnel,
  plus: Ph.Plus,
  lock: Ph.Lock,
  "arrow-up-right": Ph.ArrowUpRight,
  "arrow-down-right": Ph.ArrowDownRight,
  "sidebar-close": Ph.SidebarSimple,
  "sidebar-open": Ph.Sidebar,
  "check-circle": Ph.CheckCircle,
  "alert-circle": Ph.WarningCircle,
  warning: Ph.Warning,
  undo: Ph.ArrowCounterClockwise,
  logout: Ph.SignOut,
  user: Ph.User,
  settings: Ph.GearSix,
  key: Ph.Key,
  "hand-heart": Ph.HandHeart,
  "rows-3": Ph.Rows,
  "rows-2": Ph.SquaresFour,
  sun: Ph.Sun,
  moon: Ph.Moon,
  monitor: Ph.Monitor,
  check: Ph.Check,
  calendar: Ph.CalendarBlank,
  "calendar-plus": Ph.CalendarPlus,
  pencil: Ph.PencilSimple,
  "user-plus": Ph.UserPlus,
  heartbeat: Ph.Heartbeat,
  smiley: Ph.Smiley,
  tray: Ph.Tray,
  paperclip: Ph.Paperclip,
  download: Ph.DownloadSimple,
  "x-circle": Ph.XCircle,
  "arrow-counter": Ph.ArrowsCounterClockwise,
  info: Ph.Info,
  "circle-dashed": Ph.CircleDashed,
  power: Ph.Power,
} satisfies Record<string, ComponentType<Ph.IconProps>>;

export type NomeDeIcone = keyof typeof MAPA;
export type PesoDeIcone = "regular" | "fill" | "bold";

interface Props {
  name: NomeDeIcone;
  size?: number;
  weight?: PesoDeIcone;
  className?: string;
}

export function Icon({ name, size = 20, weight = "regular", className }: Props) {
  const Componente = MAPA[name];
  return <Componente size={size} weight={weight} aria-hidden="true" className={className} />;
}
