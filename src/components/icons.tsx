
import type { LucideProps } from 'lucide-react';
import { Gamepad2, Swords, PawPrint, Hammer, LayoutGrid, HomeIcon as Home, ShieldCheck, Target, Sparkles, HeartPulse, Edit3, Bug, Save, UploadCloud, RotateCcw } from 'lucide-react'; // Added Save, UploadCloud, RotateCcw

export const Icons = {
  Logo: (props: LucideProps) => <Gamepad2 {...props} />,
  Battle: Swords,
  Orblings: PawPrint,
  Crafting: Hammer,
  Dashboard: LayoutGrid,
  Home: Home,
  Knight: ShieldCheck,
  Warrior: Swords,
  Archer: Target,
  Mage: Sparkles,
  Cleric: HeartPulse,
  PencilIcon: Edit3,
  Bug: Bug,
  SaveGame: Save,
  LoadGame: UploadCloud,
  ResetGame: RotateCcw,
};

