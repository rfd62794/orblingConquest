
import type { LucideProps } from 'lucide-react';
import { Gamepad2, Swords, PawPrint, Hammer, LayoutGrid, HomeIcon as Home, ShieldCheck, Target, Sparkles, HeartPulse, Edit3, Bug } from 'lucide-react'; // Added Bug

export const Icons = {
  Logo: (props: LucideProps) => <Gamepad2 {...props} />,
  Battle: Swords,
  Orblings: PawPrint,
  Crafting: Hammer,
  Dashboard: LayoutGrid,
  Home: Home,
  Knight: ShieldCheck,
  Warrior: Swords, // Re-using Battle icon for Warrior, or could use a single Sword icon if preferred
  Archer: Target,
  Mage: Sparkles,
  Cleric: HeartPulse,
  PencilIcon: Edit3,
  Bug: Bug, // Added Bug icon
  // Add more custom or game-specific icons here
  // Example for a specific stat icon (conceptual)
  // AttackStat: (props: LucideProps) => (
  //   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
  //     <path d="m3.5 3.5 2 2" />
  //     <path d="M19 9s-2 2-4 2-3-1-3-1-1 1-2 2-1 3-1 3" />
  //     <path d="m21.5 21.5-8-8" />
  //     <path d="m15 9-1 1" />
  //   </svg>
  // ),
};
