
"use client";

import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Users, Zap, HeartHandshake, CheckCircle, XCircle, BedDouble } from "lucide-react"; // Added BedDouble for Rest
import { Icons } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useGameData } from "@/contexts/GameDataContext";
import { EditableName } from "@/components/ui/editable-name";
import { ConditionalImage } from "@/components/ui/conditional-image";

const getRoleIcon = (role: string) => {
  const orblingRole = role.split(" ")[0]; // Handles "Basic Orbling"
  switch (orblingRole) {
    case "Knight": return <Icons.Knight className="h-4 w-4 inline-block mr-1" />;
    case "Warrior": return <Icons.Warrior className="h-4 w-4 inline-block mr-1" />;
    case "Archer": return <Icons.Archer className="h-4 w-4 inline-block mr-1" />;
    case "Mage": return <Icons.Mage className="h-4 w-4 inline-block mr-1" />;
    case "Cleric": return <Icons.Cleric className="h-4 w-4 inline-block mr-1" />;
    case "Basic": return <Icons.Orblings className="h-4 w-4 inline-block mr-1" />; // For "Basic Orbling"
    default: return <Icons.Orblings className="h-4 w-4 inline-block mr-1" />; // Fallback
  }
};

export default function OrblingsPage() {
  const { gameData, updateOrblingName, toggleActivePartyMember, isGameLoaded, restAllOrblings } = useGameData();
  const { playerOrblings } = gameData;

  const activeParty = playerOrblings.filter(orbling => orbling.isActivePartyMember);
  const activePartyCount = activeParty.length;

  if (!isGameLoaded) {
    return <div className="container mx-auto p-8 text-center">Loading Orbling data...</div>;
  }

  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Orbling Sanctuary"
        description="Manage your Orblings: train them, level them up, synthesize new ones, arrange your battle party, and rest them."
      />

      <Tabs defaultValue="party" className="w-full">
        <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 mb-8">
          <TabsTrigger value="party" className="font-headline"><Users className="mr-2 h-5 w-5" />Party</TabsTrigger>
          <TabsTrigger value="training" className="font-headline"><Zap className="mr-2 h-5 w-5" />Training & Rest</TabsTrigger>
          <TabsTrigger value="breeding" className="font-headline"><HeartHandshake className="mr-2 h-5 w-5" />Synthesis</TabsTrigger>
          <TabsTrigger value="collection" className="font-headline"><Icons.Orblings className="mr-2 h-5 w-5" />Collection</TabsTrigger>
        </TabsList>

        <TabsContent value="party">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline">Your Active Party ({activePartyCount}/3)</CardTitle>
              <CardDescription>These Orblings will fight by your side. Details reflect current stats and equipped Role Core effects. Manage active members in the 'Collection' tab.</CardDescription>
            </CardHeader>
            <CardContent className="grid md:grid-cols-3 gap-4">
              {activeParty.length > 0 ? activeParty.map(orbling => (
                <Card key={orbling.id} className="overflow-hidden flex flex-col">
                  <div className="relative h-40 w-full">
                    <ConditionalImage
                      src={orbling.imageUrl}
                      alt={orbling.name}
                      fill
                      style={{ objectFit: "cover" }}
                      data-ai-hint={orbling.imageHint}
                    />
                  </div>
                  <CardHeader>
                    <CardTitle className="font-headline flex items-center">
                      {getRoleIcon(orbling.role)}
                      <EditableName
                        initialName={orbling.name}
                        onSave={(newName) => updateOrblingName(orbling.id, newName)}
                        textClassName="text-2xl font-semibold leading-none tracking-tight"
                        inputClassName="text-2xl"
                      />
                    </CardTitle>
                    <CardDescription>Level {orbling.level} {orbling.role} | {orbling.roleCore}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs flex-grow">
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                      <span>HP: {orbling.currentHp}/{orbling.stats.hp}</span>
                      <span>MP: {orbling.currentMp}/{orbling.stats.mp}</span>
                      <span>ATK: {orbling.stats.atk}</span>
                      <span>DEF: {orbling.stats.def}</span>
                      <span>MATK: {orbling.stats.matk}</span>
                      <span>MDEF: {orbling.stats.mdef}</span>
                      <span>SPD: {orbling.stats.spd}</span>
                    </div>
                    <Separator className="my-1" />
                    <div className="space-y-0.5">
                       <div className="flex justify-between"><span>HP:</span><span>{orbling.currentHp}/{orbling.stats.hp}</span></div>
                       <Progress value={(orbling.currentHp / orbling.stats.hp) * 100} className="h-2" indicatorClassName="bg-green-500"/>
                    </div>
                     <div className="space-y-0.5">
                       <div className="flex justify-between"><span>MP:</span><span>{orbling.currentMp}/{orbling.stats.mp}</span></div>
                       <Progress value={(orbling.currentMp / orbling.stats.mp) * 100} className="h-2" indicatorClassName="bg-blue-500"/>
                    </div>
                    <Separator className="my-1" />
                    <div className="space-y-0.5">
                       <span>XP: {orbling.xp}/100</span> {/* Assuming 100 XP for next level for display */}
                       <Progress value={(orbling.xp / 100) * 100} className="h-2" />
                    </div>
                    <div className="space-y-0.5">
                       <span>RP: {orbling.rp}</span>
                       <Progress value={(orbling.rp / 50) * 100} className="h-2" /> {/* Assuming 50 RP for some milestone */}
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
              )) : (
                <p className="md:col-span-3 text-center text-muted-foreground py-8">
                  No Orblings in active party. Add some from your Collection.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="training">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline">Training & Resting Grounds</CardTitle>
              <CardDescription>Orblings gain XP from battles. RP unlocks skills. Rest your Orblings here to restore their HP and MP.</CardDescription>
            </CardHeader>
            <CardContent className="text-center space-y-6">
              <div className="p-6 border rounded-lg bg-muted/30">
                <Zap className="mx-auto h-12 w-12 text-primary mb-3" />
                <p className="text-muted-foreground mb-3">Skill tree progression and assigning RP will be managed here. View stat gains upon leveling up.</p>
                <Button>Access Skill Trees (Placeholder)</Button>
              </div>
              <div className="p-6 border rounded-lg bg-muted/30">
                <BedDouble className="mx-auto h-12 w-12 text-green-500 mb-3" />
                <p className="text-muted-foreground mb-3">Completely restore all your Orblings' HP and MP so they are ready for the next adventure.</p>
                <Button onClick={restAllOrblings} variant="secondary">
                  <BedDouble className="mr-2 h-5 w-5" /> Rest All Orblings
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="breeding">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline">Synthesis Lab</CardTitle>
              <CardDescription>Pair two Orblings to produce a new Level 1 Orbling. The child's stats and potential are derived from its parents.</CardDescription>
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
              <CardDescription>View all Orblings. Manage your active party (max 3) from here.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {playerOrblings.map(orbling => (
                <Card
                  key={orbling.id}
                  className={`overflow-hidden text-center flex flex-col ${orbling.isActivePartyMember ? 'border-primary ring-2 ring-primary' : ''}`}
                >
                   <div className="relative h-32 w-full">
                    <ConditionalImage
                      src={orbling.imageUrl}
                      alt={orbling.name}
                      fill
                      style={{ objectFit: "cover" }}
                      data-ai-hint={orbling.imageHint}
                    />
                     {orbling.isActivePartyMember && (
                        <Badge className="absolute top-2 right-2 bg-primary/80 backdrop-blur-sm text-primary-foreground">Active</Badge>
                     )}
                  </div>
                  <CardHeader className="p-3">
                    <CardTitle className="font-headline text-base flex items-center justify-center">
                      {getRoleIcon(orbling.role)}
                      <EditableName
                        initialName={orbling.name}
                        onSave={(newName) => updateOrblingName(orbling.id, newName)}
                        textClassName="text-base"
                        inputClassName="text-base"
                      />
                    </CardTitle>
                     <CardDescription className="text-xs">Lvl {orbling.level} {orbling.role} | HP: {orbling.currentHp}/{orbling.stats.hp}</CardDescription>
                     <Badge variant="outline" className="text-xs mt-1">{orbling.roleCore}</Badge>
                  </CardHeader>
                  <CardFooter className="p-2 mt-auto">
                    <Button
                      variant={orbling.isActivePartyMember ? "outline" : "default"}
                      size="sm"
                      className="w-full"
                      onClick={() => toggleActivePartyMember(orbling.id)}
                      disabled={!orbling.isActivePartyMember && activePartyCount >= 3}
                    >
                      {orbling.isActivePartyMember ?
                        <><XCircle className="mr-2 h-4 w-4" />Remove from Active</> :
                        <><CheckCircle className="mr-2 h-4 w-4" />Add to Active</>
                      }
                    </Button>
                  </CardFooter>
                </Card>
              ))}
               <Card className="flex items-center justify-center aspect-square border-dashed">
                  <Link href="/crafting" className="text-center">
                    <Icons.Crafting className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
                    <p className="text-muted-foreground text-sm p-2">Craft new Role Cores to diversify your Orblings!</p>
                  </Link>
               </Card>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

