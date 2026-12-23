import {
  Atom,
  Binary,
  BrainCircuit,
  CircleHelp,
  FlaskConical,
  Grid3X3,
  LineChart,
  Orbit,
  ScatterChart,
  Sigma,
  Sparkles,
  Timer,
  TrendingDown,
  Waves,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  Timer,
  Waves,
  Orbit,
  Grid3X3,
  LineChart,
  TrendingDown,
  ScatterChart,
  Atom,
  Sigma,
  BrainCircuit,
  Binary,
  FlaskConical,
};

export function SimIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Sparkles;
  return <Icon className={className} aria-hidden="true" />;
}
