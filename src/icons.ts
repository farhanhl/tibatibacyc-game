import {
  ArrowLeft,
  ArrowRight,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Compass,
  Droplets,
  Flag,
  Hand,
  Home,
  Lock,
  LogOut,
  MessageCircle,
  Mountain,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Smartphone,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
  createElement,
  createIcons,
  type IconNode,
} from 'lucide';

const ICON_MAP = {
  ArrowLeft,
  ArrowRight,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Compass,
  Droplets,
  Flag,
  Hand,
  Home,
  Lock,
  LogOut,
  MessageCircle,
  Mountain,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Smartphone,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} satisfies Record<string, IconNode>;

export type UiIconName = keyof typeof ICON_MAP;

export function initIcons(root?: Element | Document | DocumentFragment): void {
  createIcons({
    icons: ICON_MAP,
    attrs: {
      class: 'ui-icon',
      'aria-hidden': 'true',
      'stroke-width': 2.25,
    },
    root,
  });
}

export function createIconSvg(name: UiIconName, className?: string): SVGElement {
  return createElement(ICON_MAP[name], {
    class: className ? `ui-icon ${className}` : 'ui-icon',
    'aria-hidden': 'true',
    'stroke-width': 2.25,
  });
}
