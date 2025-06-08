
import Image from "next/image";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Users, Zap, HeartHandshake } from "lucide-react";
import { Icons } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

// Placeholder Orbling Data aligned with GDD
const placeholderOrblings = [
  { 
    id: 1, name: "Valiant", role: "Knight", level: 5, xp: 60, rp: 12, 
    stats: { hp: 120, mp: 30, atk: 25, def: 45, matk: 10, mdef: 25, spd: 15 }, 
    roleCore: "Knight Core", growthPotentials: { hp: "High", def: "High", atk: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "knight creature" 
  },
  { 
    id: 2, name: "Fury", role: "Warrior", level: 6, xp: 30, rp: 15, 
    stats: { hp: 100, mp: 20, atk: 50, def: 30, matk: 5, mdef: 15, spd: 25 }, 
    roleCore: "Warrior Core", growthPotentials: { atk: "High", hp: "Average", spd: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "warrior beast" 
  },
  { 
    id: 3, name: "Hawkeye", role: "Archer", level: 4, xp: 80, rp: 10, 
    stats: { hp: 80, mp: 40, atk: 35, def: 20, matk: 20, mdef: 20, spd: 40 }, 
    roleCore: "Archer Core", growthPotentials: { spd: "High", atk: "Average", mp: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "archer animal" 
  },
  { 
    id: 4, name: "Mystico", role: "Mage", level: 5, xp: 45, rp: 18, 
    stats: { hp: 70, mp: 80, atk: 10, def: 15, matk: 45, mdef: 35, spd: 20 }, 
    roleCore: "Mage Core", growthPotentials: { matk: "High", mp: "High", mdef: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "magic spirit" 
  },
  { 
    id: 5, name: "Serene", role: "Cleric", level: 4, xp: 70, rp: 16, 
    stats: { hp: 90, mp: 70, atk: 15, def: 25, matk: 25, mdef: 40, spd: 18 }, 
    roleCore: "Cleric Core", growthPotentials: { mdef: "High", mp: "Average", hp: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "healing fae" 
  },
];

const getRoleIcon = (role: string) => {
  switch (role) {
    case "Knight": return <Icons.Knight className="h-4 w-4 inline-block mr-1" />;
    case "Warrior": return <Icons.Warrior className="h-4 w-4 inline-block mr-1" />;
    case "Archer": return <Icons.Archer className="h-4 w-4 inline-block mr-1" />;
    case "Mage": return <Icons.Mage className="h-4 w-4 inline-block mr-1" />;
    case "Cleric": return <Icons.Cleric className="h-4 w-4 inline-block mr-1" />;
    default: return null;
  }
};

export default function OrblingsPage() {
  const activeParty = placeholderOrblings.slice(0, 3);

  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Orbling Sanctuary"
        description="Manage your Orblings: train them, level them up, synthesize new ones, and arrange your battle party."
      />

      <Tabs defaultValue="party" className="w-full">
        <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 mb-8">
          <TabsTrigger value="party" className="font-headline"><Users className="mr-2 h-5 w-5" />Party</TabsTrigger>
          <TabsTrigger value="training" className="font-headline"><Zap className="mr-2 h-5 w-5" />Training</TabsTrigger>
          <TabsTrigger value="breeding" className="font-headline"><HeartHandshake className="mr-2 h-5 w-5" />Synthesis</TabsTrigger>
          <TabsTrigger value="collection" className="font-headline"><Icons.Orblings className="mr-2 h-5 w-5" />Collection</TabsTrigger>
        </TabsList>

        <TabsContent value="party">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline">Your Active Party (Max 3)</CardTitle>
              <CardDescription>These Orblings will fight by your side. Details reflect base stats and equipped Role Core effects.</CardDescription>
            </CardHeader>
            <CardContent className="grid md:grid-cols-3 gap-4">
              {activeParty.map(orbling => (
                <Card key={orbling.id} className="overflow-hidden flex flex-col">
                  <div className="relative h-40 w-full">
                    <Image src={orbling.imageUrl} alt={orbling.name} layout="fill" objectFit="cover" data-ai-hint={orbling.imageHint} />
                  </div>
                  <CardHeader>
                    <CardTitle className="font-headline flex items-center">{getRoleIcon(orbling.role)}{orbling.name}</CardTitle>
                    <CardDescription>Level {orbling.level} {orbling.role} | {orbling.roleCore}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs flex-grow">
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                      <span>HP: {orbling.stats.hp}</span>
                      <span>MP: {orbling.stats.mp}</span>
                      <span>ATK: {orbling.stats.atk}</span>
                      <span>DEF: {orbling.stats.def}</span>
                      <span>MATK: {orbling.stats.matk}</span>
                      <span>MDEF: {orbling.stats.mdef}</span>
                      <span>SPD: {orbling.stats.spd}</span>
                    </div>
                    <Separator className="my-1" />
                    <div className="space-y-0.5">
                      <span>XP: {orbling.xp}/100</span>
                      <Progress value={orbling.xp} className="h-2" />
                    </div>
                    <div className="space-y-0.5">
                      <span>RP: {orbling.rp}</span>
                      <Progress value={(orbling.rp / 50) * 100} className="h-2" /> {/* Assuming max RP display up to 50 for progress */}
                    </div>
                    <Separator className="my-1" />
                    <p className="font-semibold">Potentials:</p>
                    <ul className="list-disc list-inside ml-1">
                      {Object.entries(orbling.growthPotentials).map(([stat, potential]) => (
                        <li key={stat}>{stat.toUpperCase()}: {potential}</li>
                      ))}
                    </ul>
                  </CardContent>
                  <CardFooter>
                    <Button variant="outline" size="sm" className="w-full">View Details / Skills</Button>
                  </CardFooter>
                </Card>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="training">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline">Training Grounds</CardTitle>
              <CardDescription>Orblings gain XP from battles to Level Up, increasing base stats. They also gain Role Points (RP) to unlock new skills from their equipped Role Core's skill tree. Both XP and RP are shared equally among all 3 Orblings in the active battle party.</CardDescription>
            </CardHeader>
            <CardContent className="text-center">
              <Zap className="mx-auto h-16 w-16 text-primary mb-4" />
              <p className="text-muted-foreground">Skill tree progression and assigning RP will be managed here. View stat gains upon leveling up.</p>
              <Button className="mt-6">Access Skill Trees (Placeholder)</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="breeding">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline">Synthesis Lab</CardTitle>
              <CardDescription>Pair two Orblings to produce a new Level 1 Orbling. The child's starting base stats and growth potential are derived from an average of its parents. It also inherits 25% of the sum of the highest RP achieved by each parent in any single Role Core tree (applied to child's first equipped core). A compatibility bonus (+5-10% starting stats) is given if both parents spent at least 20 RP in the same Role.</CardDescription>
            </CardHeader>
            <CardContent className="text-center">
              <HeartHandshake className="mx-auto h-16 w-16 text-accent mb-4" />
              <p className="text-muted-foreground">Select two parent Orblings. The Synthesis Lab interface will clearly display inherited stats, growth potential, and potential inherited RP before confirmation.</p>
              <Button variant="secondary" className="mt-6">Initiate Synthesis (Placeholder)</Button>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="collection">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline">Orbling Collection</CardTitle>
              <CardDescription>View all Orblings you have discovered and raised. Each Orbling is an elemental "blank slate," and its potential is clear.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {placeholderOrblings.map(orbling => (
                <Card key={orbling.id} className="overflow-hidden text-center">
                   <div className="relative h-32 w-full">
                    <Image src={orbling.imageUrl} alt={orbling.name} layout="fill" objectFit="cover" data-ai-hint={orbling.imageHint} />
                  </div>
                  <CardHeader className="p-3">
                    <CardTitle className="font-headline text-base flex items-center justify-center">{getRoleIcon(orbling.role)}{orbling.name}</CardTitle>
                     <CardDescription className="text-xs">Lvl {orbling.level} {orbling.role}</CardDescription>
                     <Badge variant="outline" className="text-xs mt-1">{orbling.roleCore}</Badge>
                  </CardHeader>
                </Card>
              ))}
               <Card className="flex items-center justify-center aspect-square border-dashed">
                  <p className="text-muted-foreground text-sm p-2">More Orblings to discover!</p>
               </Card>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
