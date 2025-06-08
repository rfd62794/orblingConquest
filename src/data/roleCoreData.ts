
export interface Skill {
  name: string;
  rpRequired: number;
  description: string;
  type: 'Passive' | 'Active'; 
}

export interface RoleCoreData {
  id: string; 
  name: string; 
  roleProvided: string; 
  skills: Skill[];
}

export const ROLE_CORE_DATA: RoleCoreData[] = [
  {
    id: "knight_core",
    name: "Knight Core",
    roleProvided: "Knight",
    skills: [
      { name: "Taunt", rpRequired: 2, description: "Forces an enemy to target the Knight for 1 turn.", type: 'Active' },
      { name: "Shield Bash", rpRequired: 5, description: "Deals minor damage and may stun the target.", type: 'Active' },
      { name: "Improved Guard", rpRequired: 10, description: "+10% DEF", type: 'Passive' },
      { name: "Guard Ally", rpRequired: 20, description: "Takes the next hit for a chosen ally.", type: 'Active' },
      { name: "Iron Wall", rpRequired: 35, description: "Greatly reduces damage taken for 2 turns.", type: 'Active' },
      { name: "Unyielding", rpRequired: 50, description: "+20% HP", type: 'Passive' },
    ],
  },
  {
    id: "warrior_core",
    name: "Warrior Core",
    roleProvided: "Warrior",
    skills: [
      { name: "Power Strike", rpRequired: 2, description: "A powerful melee attack.", type: 'Active' },
      { name: "Armor Break", rpRequired: 6, description: "Reduces target's DEF for 2 turns.", type: 'Active' },
      { name: "Frenzy", rpRequired: 12, description: "+10% ATK", type: 'Passive' },
      { name: "Mighty Cleave", rpRequired: 22, description: "Attacks primary target and deals minor damage to adjacent enemies.", type: 'Active' },
      { name: "Battle Roar", rpRequired: 40, description: "Increases party ATK at the start of battle.", type: 'Passive' },
      { name: "Executioner", rpRequired: 55, description: "Deals significantly more damage to targets below 30% HP.", type: 'Active' },
    ],
  },
  {
    id: "archer_core",
    name: "Archer Core",
    roleProvided: "Archer",
    skills: [
      { name: "Aimed Shot", rpRequired: 2, description: "A precise shot with increased accuracy.", type: 'Active' },
      { name: "Multi-Shot", rpRequired: 6, description: "Hits 2-3 random enemies for light damage.", type: 'Active' },
      { name: "Eagle Eye", rpRequired: 12, description: "+10% SPD", type: 'Passive' },
      { name: "Piercing Arrow", rpRequired: 22, description: "Ignores a portion of the target's DEF.", type: 'Active' },
      { name: "Volley", rpRequired: 40, description: "Damages all enemies.", type: 'Active' },
      { name: "Sharpshooter", rpRequired: 55, description: "+15% Critical Hit Chance", type: 'Passive' },
    ],
  },
  {
    id: "mage_core",
    name: "Mage Core",
    roleProvided: "Mage",
    skills: [
      { name: "Fireball", rpRequired: 2, description: "Deals fire damage to a single target.", type: 'Active' },
      { name: "Ice Shard", rpRequired: 6, description: "Deals ice damage and may slow the target.", type: 'Active' },
      { name: "Arcane Intellect", rpRequired: 12, description: "+10% MATK", type: 'Passive' },
      { name: "Chain Lightning", rpRequired: 22, description: "Hits primary target and jumps to 1-2 others.", type: 'Active' },
      { name: "Mana Font", rpRequired: 40, description: "+20% MP", type: 'Passive' },
      { name: "Meteor Swarm", rpRequired: 55, description: "Deals heavy fire damage to all enemies.", type: 'Active' },
    ],
  },
  {
    id: "cleric_core",
    name: "Cleric Core",
    roleProvided: "Cleric",
    skills: [
      { name: "Minor Heal", rpRequired: 2, description: "Restores a small amount of HP to one ally.", type: 'Active' },
      { name: "Blessing", rpRequired: 6, description: "Increases an ally's DEF for 2 turns.", type: 'Active' },
      { name: "Divine Grace", rpRequired: 12, description: "+10% MDEF", type: 'Passive' },
      { name: "Group Heal", rpRequired: 22, description: "Restores a moderate amount of HP to all allies.", type: 'Active' },
      { name: "Resilience", rpRequired: 40, description: "Party starts battle with MDEF Up.", type: 'Passive' },
      { name: "Revitalize", rpRequired: 55, description: "Fully heals one ally and removes negative status effects.", type: 'Active' },
    ],
  },
  {
    id: "basic_core",
    name: "Basic Core",
    roleProvided: "Basic Orbling",
    skills: [
      { name: "Tackle", rpRequired: 1, description: "A simple physical attack.", type: 'Active' },
      { name: "Quick Dodge", rpRequired: 3, description: "+5% SPD", type: 'Passive' },
      { name: "Fortify", rpRequired: 6, description: "+5% HP", type: 'Passive' },
      { name: "Tough Hide", rpRequired: 10, description: "+3% DEF & MDEF.", type: 'Passive' },
      { name: "Focused Strike", rpRequired: 15, description: "A slightly stronger physical attack.", type: 'Active' },
    ],
  },
];
