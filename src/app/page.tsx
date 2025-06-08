
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Icons } from "@/components/icons";
import { PageHeader } from "@/components/ui/page-header";
import { ConditionalImage } from "@/components/ui/conditional-image"; // Import ConditionalImage

interface FeatureCardProps {
  title: string;
  description: string;
  href: string;
  icon: React.ElementType;
  imageSrc: string;
  imageAlt: string;
  imageHint: string;
}

function FeatureCard({ title, description, href, icon: Icon, imageSrc, imageAlt, imageHint }: FeatureCardProps) {
  return (
    <Card className="flex flex-col overflow-hidden shadow-lg transition-all hover:shadow-xl">
      <CardHeader className="p-0">
        <div className="relative h-48 w-full">
          <ConditionalImage // Use ConditionalImage
            src={imageSrc}
            alt={imageAlt}
            fill
            sizes="100vw"
            style={{ objectFit: "cover" }} // Use style for objectFit with fill
            data-ai-hint={imageHint}
          />
        </div>
      </CardHeader>
      <CardContent className="flex-grow p-6">
        <div className="mb-3 flex items-center space-x-2">
          <Icon className="h-6 w-6 text-primary" />
          <CardTitle className="font-headline text-2xl">{title}</CardTitle>
        </div>
        <CardDescription className="text-base">{description}</CardDescription>
      </CardContent>
      <CardFooter className="p-6 pt-0">
        <Button asChild className="w-full">
          <Link href={href}>Explore {title}</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

export default function HomePage() {
  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Welcome to Orbling Conquest!"
        description="Crash-landed on an uncharted planet, use your ship's Synthesis Lab to research, train, and breed Orblings. Survive and thrive in this turn-based RPG."
        className="mb-12"
      />

      <section className="mb-16">
        <div className="relative h-64 md:h-96 w-full overflow-hidden rounded-xl shadow-2xl">
           <ConditionalImage // Use ConditionalImage
            src="https://placehold.co/1200x400.png"
            alt="Orbling Conquest hero image"
            fill
            sizes="100vw"
            style={{ objectFit: "cover" }} // Use style for objectFit with fill
            data-ai-hint="alien planet landscape ruins"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent flex flex-col items-center justify-end p-8 text-center">
            <h2 className="font-headline text-3xl md:text-5xl font-bold text-primary-foreground mb-4">
              Your Adventure Awaits
            </h2>
            <p className="text-lg md:text-xl text-primary-foreground/90 max-w-2xl">
              Discover the adaptable Orbling species, master tactical combat using the Role Trinity, and uncover the secrets of Genus Orbus.
            </p>
          </div>
        </div>
      </section>

      <section>
        <h3 className="font-headline text-2xl sm:text-3xl font-semibold mb-8 text-center">
          Core Gameplay Loop: Battle → Train → Breed
        </h3>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <FeatureCard
            title="Battle System"
            description="Engage in strategic 3v3 turn-based combat. Outsmart foes using physical/magical attacks and distinct Role skills."
            href="/explore"
            icon={Icons.Battle}
            imageSrc="https://placehold.co/600x400.png"
            imageAlt="Orbling Battle Scene"
            imageHint="fantasy rpg battle"
          />
          <FeatureCard
            title="Orbling Training & Synthesis"
            description="Train Orblings to gain XP/RP, unlock skills via Role Cores. Synthesize new Orblings with inherited stats and potentials."
            href="/orblings"
            icon={Icons.Orblings}
            imageSrc="https://placehold.co/600x400.png"
            imageAlt="Orblings Training and Breeding"
            imageHint="monster evolution"
          />
          <FeatureCard
            title="Role Core Crafting"
            description="Gather materials from enemy Orblings. Craft essential Role Cores (Knight, Warrior, Archer, Mage, Cleric) to define your Orblings' abilities."
            href="/crafting"
            icon={Icons.Crafting}
            imageSrc="https://placehold.co/600x400.png"
            imageAlt="Crafting System for Role Cores"
            imageHint="fantasy workshop"
          />
        </div>
      </section>
    </div>
  );
}

    