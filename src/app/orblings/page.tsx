import Image from "next/image";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Users, Zap, HeartHandshake, ShieldCheck } from "lucide-react"; // More specific icons
import { Icons } from "@/components/icons";

// Placeholder Orbling Data
const placeholderOrblings = [
  { id: 1, name: "Sparky", role: "Attacker", level: 5, xp: 60, imageHint: "electric creature", imageUrl: "https://placehold.co/150x150.png" },
  { id: 2, name: "Rocky", role: "Defender", level: 3, xp: 30, imageHint: "rock monster", imageUrl: "https://placehold.co/150x150.png" },
  { id: 3, name: "Leafy", role: "Support", level: 4, xp: 80, imageHint: "plant animal", imageUrl: "https://placehold.co/150x150.png" },
];

export default function OrblingsPage() {
  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Orbling Sanctuary"
        description="Manage your Orblings: train them, level them up, breed new ones, and arrange your battle party."
      />

      <Tabs defaultValue="party" className="w-full">
        <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 mb-8">
          <TabsTrigger value="party" className="font-headline"><Users className="mr-2 h-5 w-5" />Party</TabsTrigger>
          <TabsTrigger value="training" className="font-headline"><Zap className="mr-2 h-5 w-5" />Training</TabsTrigger>
          <TabsTrigger value="breeding" className="font-headline"><HeartHandshake className="mr-2 h-5 w-5" />Breeding</TabsTrigger>
          <TabsTrigger value="collection" className="font-headline"><Icons.Orblings className="mr-2 h-5 w-5" />Collection</TabsTrigger>
        </TabsList>

        <TabsContent value="party">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline">Your Active Party</CardTitle>
              <CardDescription>These Orblings will fight by your side. Drag and drop to rearrange (feature coming soon).</CardDescription>
            </CardHeader>
            <CardContent className="grid md:grid-cols-3 gap-4">
              {placeholderOrblings.slice(0,3).map(orbling => (
                <Card key={orbling.id} className="overflow-hidden">
                  <div className="relative h-40 w-full">
                    <Image src={orbling.imageUrl} alt={orbling.name} layout="fill" objectFit="cover" data-ai-hint={orbling.imageHint} />
                  </div>
                  <CardHeader>
                    <CardTitle className="font-headline">{orbling.name}</CardTitle>
                    <CardDescription>Level {orbling.level} - {orbling.role}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">XP: {orbling.xp}/100</p>
                    <Progress value={orbling.xp} className="mt-1 h-2" />
                  </CardContent>
                  <CardFooter>
                    <Button variant="outline" size="sm" className="w-full">View Details</Button>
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
              <CardDescription>Invest resources to level up your Orblings and unlock powerful skills.</CardDescription>
            </CardHeader>
            <CardContent className="text-center">
              <Zap className="mx-auto h-16 w-16 text-primary mb-4" />
              <p className="text-muted-foreground">Training activities and skill tree progression will be displayed here. Earn XP and RP (Role Points) to enhance your Orblings.</p>
              <Button className="mt-6">Start Training Session (Placeholder)</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="breeding">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline">Breeding Center</CardTitle>
              <CardDescription>Combine two Orblings to synthesize new ones with inherited stats and potentially new traits.</CardDescription>
            </CardHeader>
            <CardContent className="text-center">
              <HeartHandshake className="mx-auto h-16 w-16 text-accent mb-4" />
              <p className="text-muted-foreground">Select two parent Orblings to see potential offspring. Stat inheritance mechanics and unique breeding combinations will be available.</p>
              <Button variant="secondary" className="mt-6">Initiate Breeding (Placeholder)</Button>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="collection">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline">Orbling Collection</CardTitle>
              <CardDescription>View all Orblings you have discovered and captured.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {placeholderOrblings.map(orbling => (
                <Card key={orbling.id} className="overflow-hidden text-center">
                   <div className="relative h-32 w-full">
                    <Image src={orbling.imageUrl} alt={orbling.name} layout="fill" objectFit="cover" data-ai-hint={orbling.imageHint} />
                  </div>
                  <CardHeader className="p-3">
                    <CardTitle className="font-headline text-lg">{orbling.name}</CardTitle>
                     <CardDescription className="text-xs">Lvl {orbling.level}</CardDescription>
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
