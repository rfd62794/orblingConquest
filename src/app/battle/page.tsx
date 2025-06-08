
import Image from "next/image";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Icons } from "@/components/icons";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button"; // Added Button import

// Placeholder Orbling Data for Battle
const playerParty = [
  { id: 1, name: "Valiant", role: "Knight", hp: 120, maxHp: 120, mp: 30, maxMp: 30, imageUrl: "https://placehold.co/80x80.png", imageHint: "knight creature sprite" },
  { id: 2, name: "Fury", role: "Warrior", hp: 100, maxHp: 100, mp: 20, maxMp: 20, imageUrl: "https://placehold.co/80x80.png", imageHint: "warrior beast sprite" },
  { id: 3, name: "Hawkeye", role: "Archer", hp: 80, maxHp: 80, mp: 40, maxMp: 40, imageUrl: "https://placehold.co/80x80.png", imageHint: "archer animal sprite" },
];

const enemyParty = [
  { id: 101, name: "Gruntling", role: "Basic Orbling", hp: 70, maxHp: 70, mp: 10, maxMp: 10, imageUrl: "https://placehold.co/80x80.png", imageHint: "basic monster sprite" },
  { id: 102, name: "Rockhide", role: "Knight Orbling", hp: 150, maxHp: 150, mp: 20, maxMp: 20, imageUrl: "https://placehold.co/80x80.png", imageHint: "rock tank sprite" },
];

const getRoleIcon = (role: string) => {
  const orblingRole = role.split(" ")[0]; // Basic Orbling -> Basic, Knight Orbling -> Knight
  switch (orblingRole) {
    case "Knight": return <Icons.Knight className="h-4 w-4" />;
    case "Warrior": return <Icons.Warrior className="h-4 w-4" />;
    case "Archer": return <Icons.Archer className="h-4 w-4" />;
    case "Mage": return <Icons.Mage className="h-4 w-4" />;
    case "Cleric": return <Icons.Cleric className="h-4 w-4" />;
    default: return <Icons.Orblings className="h-4 w-4" />;
  }
};


interface OrblingBattleCardProps {
  orbling: { id: number; name: string; role: string; hp: number; maxHp: number; mp: number; maxMp: number; imageUrl: string; imageHint: string; };
  isPlayer?: boolean;
}

function OrblingBattleCard({ orbling, isPlayer = true }: OrblingBattleCardProps) {
  return (
    <Card className="flex flex-col items-center p-3 bg-card/80 shadow-md">
      <Image src={orbling.imageUrl} alt={orbling.name} width={64} height={64} className="rounded-md mb-2" data-ai-hint={orbling.imageHint} />
      <p className="font-semibold text-sm flex items-center gap-1">{getRoleIcon(orbling.role)} {orbling.name}</p>
      <Badge variant="outline" className="text-xs mb-1">{orbling.role}</Badge>
      <div className="w-full text-xs space-y-1">
        <div className="flex items-center justify-between"><span>HP:</span><span>{orbling.hp}/{orbling.maxHp}</span></div>
        <Progress value={(orbling.hp/orbling.maxHp)*100} className="h-1.5" />
        <div className="flex items-center justify-between"><span>MP:</span><span>{orbling.mp}/{orbling.maxMp}</span></div>
        <Progress value={(orbling.mp/orbling.maxMp)*100} className="h-1.5 bg-blue-500/50" indicatorClassName="bg-blue-500"/>
      </div>
    </Card>
  )
}


export default function BattlePage() {
  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Battle Arena"
        description="Face-to-face, 3v3 turn-based combat. Turn order is determined by Speed (SPD). Master the Role Trinity: Tank, Striker, Support."
      />

      {/* Battle View - Player vs Enemy */}
      <Card className="mb-8">
        <CardHeader>
            <CardTitle className="font-headline flex items-center gap-2">
                <Icons.Battle className="h-6 w-6 text-destructive" /> Combat Zone
            </CardTitle>
            <CardDescription>The heat of the battle unfolds here. Enemy Orblings mirror player Roles.</CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          <div className="relative aspect-[16/7] bg-background border-2 border-dashed border-border rounded-lg flex items-end justify-around p-4 overflow-hidden">
            {/* Player Party Display */}
            <div className="flex gap-2 sm:gap-4 z-10">
              {playerParty.map((orbling) => (
                <OrblingBattleCard key={orbling.id} orbling={orbling} isPlayer={true} />
              ))}
            </div>
            
            {/* VS Separator */}
            <div className="absolute inset-0 flex items-center justify-center">
                <p className="font-headline text-4xl text-muted-foreground/50 transform -skew-y-6">VS</p>
            </div>

            {/* Enemy Party Display */}
            <div className="flex gap-2 sm:gap-4 z-10">
              {enemyParty.map((orbling) => (
                 <OrblingBattleCard key={orbling.id} orbling={orbling} isPlayer={false}/>
              ))}
            </div>
             <Image src="https://placehold.co/1200x350.png" alt="Battle Arena Background" layout="fill" objectFit="cover" className="opacity-20" data-ai-hint="battle arena fantasy" />
          </div>
          <Separator className="my-6" />
          <p className="text-center text-muted-foreground">
            Battle interface, turn queue, skill selection, and action log will be displayed here.
          </p>
        </CardContent>
      </Card>
      
      <div className="grid md:grid-cols-2 gap-8">
        {/* Player Action Panel (Placeholder) */}
        <Card>
          <CardHeader>
            <CardTitle className="font-headline">Your Turn: Valiant</CardTitle>
            <CardDescription>Select an action for your Orbling.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
             <Button className="w-full">Attack</Button>
             <Button variant="outline" className="w-full">Use Skill (e.g. Taunt)</Button>
             <Button variant="outline" className="w-full">Defend</Button>
             <Button variant="ghost" className="w-full text-muted-foreground">Pass Turn / Use Item</Button>
          </CardContent>
        </Card>

        {/* Battle Log (Placeholder) */}
        <Card>
          <CardHeader>
            <CardTitle className="font-headline">Battle Log</CardTitle>
            <CardDescription>Events of the battle.</CardDescription>
          </CardHeader>
          <CardContent className="h-[150px] overflow-y-auto bg-muted/30 p-3 rounded-md text-sm space-y-1">
            <p><span className="text-primary font-semibold">Valiant</span> used <span className="text-blue-500">Shield Bash</span> on <span className="text-destructive">Gruntling</span>!</p>
            <p><span className="text-destructive font-semibold">Gruntling</span> took 15 damage.</p>
            <p><span className="text-destructive font-semibold">Rockhide</span> used <span className="text-blue-500">Taunt</span>. Party defense raised!</p>
            <p>Turn order: Valiant, Hawkeye, Rockhide, Fury, Gruntling.</p>
          </CardContent>
        </Card>
      </div>


      <section className="mt-12">
        <h3 className="font-headline text-2xl font-semibold mb-4 text-center md:text-left">Core Battle Mechanics (GDD)</h3>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground bg-card p-6 rounded-lg shadow">
          <li>Turn order determined by Speed (SPD) stat.</li>
          <li>Physical damage (ATK vs DEF) and Magical damage (MATK vs MDEF).</li>
          <li>Distinct skill sets for Roles (e.g., Melee Striker: high single-target; Ranged Striker: multi-hit, status; Magical Striker: AoE, utility).</li>
          <li>XP and RP shared equally among all 3 active party members after victory.</li>
          <li>Skills unlocked via RP in Role Core's linear skill tree.</li>
          <li>Status effects and buffs/debuffs.</li>
          <li>Enemy Orbling AI with role-specific behaviors and drops.</li>
          <li>Victory/Defeat screens and rewards (Gold, Materials).</li>
        </ul>
      </section>
    </div>
  );
}

    