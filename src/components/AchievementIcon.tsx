import React from 'react';
import {
  AlertOctagon,
  ArrowLeftRight,
  Award,
  Axe,
  Ban,
  Biohazard,
  Bomb,
  Bone,
  Bot,
  Brain,
  Castle,
  Cat,
  Clock,
  Crosshair,
  Crown,
  Dices,
  Droplet,
  Flame,
  Gem,
  Ghost,
  Hammer,
  Handshake,
  Headphones,
  HeartPulse,
  Infinity as InfinityIcon,
  LayoutGrid,
  LucideIcon,
  Medal,
  Moon,
  Mountain,
  NotebookPen,
  Orbit,
  Palette,
  PawPrint,
  Shield,
  ShieldAlert,
  ShieldPlus,
  Skull,
  Sliders,
  Snowflake,
  Sparkles,
  Star,
  Sword,
  Swords,
  Target,
  Timer,
  Trophy,
  Tv,
  UserCheck,
  VolumeX,
  Wifi,
  Zap,
} from 'lucide-react';

export type AchievementIconId =
  | 'Trophy'
  | 'Swords'
  | 'Medal'
  | 'Award'
  | 'Clock'
  | 'Flame'
  | 'Zap'
  | 'Skull'
  | 'Orbit'
  | 'Sparkles'
  | 'Bomb'
  | 'Hammer'
  | 'Wifi'
  | 'Ghost'
  | 'Gem'
  | 'HeartPulse'
  | 'Castle'
  | 'Timer'
  | 'ShieldAlert'
  | 'Dices'
  | 'Crosshair'
  | 'Droplet'
  | 'Sword'
  | 'Biohazard'
  | 'Shield'
  | 'Bot'
  | 'Handshake'
  | 'PawPrint'
  | 'Tv'
  | 'Mountain'
  | 'Bone'
  | 'ShieldPlus'
  | 'LayoutGrid'
  | 'Snowflake'
  | 'Star'
  | 'ArrowLeftRight'
  | 'Target'
  | 'Cat'
  | 'Crown'
  | 'Palette'
  | 'Sliders'
  | 'Brain'
  | 'Headphones'
  | 'NotebookPen'
  | 'Ban'
  | 'AlertOctagon'
  | 'UserCheck'
  | 'VolumeX'
  | 'Moon'
  | 'Infinity'
  | 'Axe';

export const ACHIEVEMENT_ICON_MAP: Record<AchievementIconId, LucideIcon> = {
  Trophy,
  Swords,
  Medal,
  Award,
  Clock,
  Flame,
  Zap,
  Skull,
  Orbit,
  Sparkles,
  Bomb,
  Hammer,
  Wifi,
  Ghost,
  Gem,
  HeartPulse,
  Castle,
  Timer,
  ShieldAlert,
  Dices,
  Crosshair,
  Droplet,
  Sword,
  Axe,
  Shield,
  Bot,
  Handshake,
  PawPrint,
  Tv,
  Biohazard,
  Bone,
  ShieldPlus,
  LayoutGrid,
  Snowflake,
  Star,
  ArrowLeftRight,
  Target,
  Cat,
  Crown,
  Palette,
  Sliders,
  Mountain,
  Brain,
  Headphones,
  NotebookPen,
  Ban,
  AlertOctagon,
  UserCheck,
  VolumeX,
  Moon,
  Infinity: InfinityIcon,
};

interface AchievementIconProps {
  icon: AchievementIconId;
  className?: string;
}

export const AchievementIcon: React.FC<AchievementIconProps> = ({
  icon,
  className = 'h-5 w-5',
}) => {
  const IconComp = ACHIEVEMENT_ICON_MAP[icon] ?? Award;
  return <IconComp className={className} aria-hidden="true" />;
};
