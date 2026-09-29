import * as Ph from "@phosphor-icons/react";

/**
 * Wrapper único para os ícones do sistema.
 *
 * Regra 6 do documento:
 *   - Biblioteca única: Phosphor Icons.
 *   - Peso Regular por padrão.
 *   - Peso Fill apenas no item ativo da navegação.
 *   - Tamanhos: 16 px em tabela · 20 px padrão · 24 px em navegação
 *     e barra de topo.
 *   - Cor herdada do texto adjacente (currentColor).
 *
 * Um mapa de aliases estáveis desacopla os componentes dos nomes
 * exatos do Phosphor. Se a biblioteca mudar, muda-se aqui.
 */
const MAP = {
  "house":            Ph.House,
  "receipt":          Ph.Receipt,
  "file-text":        Ph.FileText,
  "folder":           Ph.FolderOpen,
  "clipboard-text":   Ph.ClipboardText,
  "users":            Ph.Users,
  "shield-check":     Ph.ShieldCheck,
  "search":           Ph.MagnifyingGlass,
  "bell":             Ph.Bell,
  "chevron-right":    Ph.CaretRight,
  "chevron-up":       Ph.CaretUp,
  "chevron-down":     Ph.CaretDown,
  "chevron-left":     Ph.CaretLeft,
  "arrow-left":       Ph.ArrowLeft,
  "x":                Ph.X,
  "trash":            Ph.Trash,
  "filter":           Ph.Funnel,
  "download":         Ph.DownloadSimple,
  "plus":             Ph.Plus,
  "lock":             Ph.Lock,
  "arrow-up-right":   Ph.ArrowUpRight,
  "arrow-down-right": Ph.ArrowDownRight,
  "sidebar-close":    Ph.SidebarSimple,
  "sidebar-open":     Ph.Sidebar,
  "check-circle":     Ph.CheckCircle,
  "alert-circle":     Ph.WarningCircle,
  "warning":          Ph.Warning,
  "undo":             Ph.ArrowCounterClockwise,
  "logout":           Ph.SignOut,
  "user":             Ph.User,
  "settings":         Ph.GearSix,
  "key":              Ph.Key,
  "hand-heart":       Ph.HandHeart,
  "rows-3":           Ph.Rows,
  "rows-2":           Ph.SquaresFour,
  "sun":              Ph.Sun,
  "moon":             Ph.Moon,
  "monitor":          Ph.Monitor,
  "check":            Ph.Check,
  "info":             Ph.Info,
  "circle-dashed":    Ph.CircleDashed,
};

export function Icon({ name, size = 20, weight = "regular", className, ...rest }) {
  const Cmp = MAP[name];
  if (!Cmp) {
    if (import.meta.env?.DEV) console.warn(`Icon "${name}" não mapeado`);
    return null;
  }
  return <Cmp size={size} weight={weight} aria-hidden="true" className={className} {...rest} />;
}
