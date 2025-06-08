
import type { LucideProps } from 'lucide-react';
import { Gamepad2, Swords, PawPrint, Hammer, LayoutGrid, HomeIcon as Home, ShieldCheck, Target, Sparkles, HeartPulse, Edit3, Bug, Save, UploadCloud, RotateCcw, Download, BookOpenText, Star } from 'lucide-react';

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
  Download: Download,
  Story: BookOpenText,
  SkillPassive: Star,
  SkillActive: BookOpenText, // Using BookOpenText for active skills as a general icon
};

export const getRoleIconComponent = (role: string): React.ElementType => {
  const orblingRole = role.split(" ")[0];
  switch (orblingRole) {
    case "Knight": return Icons.Knight;
    case "Warrior": return Icons.Warrior;
    case "Archer": return Icons.Archer;
    case "Mage": return Icons.Mage;
    case "Cleric": return Icons.Cleric;
    case "Basic": return Icons.Orblings;
    default: return Icons.Orblings;
  }
};
