import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Icons } from "@/components/icons";
import { PageHeader } from "@/components/ui/page-header";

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
          <Image
            src={imageSrc}
            alt={imageAlt}
            fill
            className="object-cover"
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
        description="Embark on an epic adventure on an alien planet. Train, battle, breed, and craft your way to victory with your team of unique Orblings."
        className="mb-12"
      />

      <section className="mb-16">
        <div className="relative h-64 md:h-96 w-full overflow-hidden rounded-xl shadow-2xl">
           <Image
            src="https://placehold.co/1200x400.png"
            alt="Orbling Conquest hero image"
            fill
            className="object-cover"
            data-ai-hint="alien planet landscape"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent flex flex-col items-center justify-end p-8 text-center">
            <h2 className="font-headline text-3xl md:text-5xl font-bold text-primary-foreground mb-4">
              Your Adventure Awaits
            </h2>
            <p className="text-lg md:text-xl text-primary-foreground/90 max-w-2xl">
              Discover powerful Orblings, master tactical combat, and uncover the secrets of this vibrant world.
            </p>
          </div>
        </div>
      </section>

      <section>
        <h3 className="font-headline text-2xl sm:text-3xl font-semibold mb-8 text-center">
          Core Features
        </h3>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <FeatureCard
            title="Battle System"
            description="Engage in strategic 3v3 turn-based combat. Outsmart your foes and lead your Orblings to victory."
            href="/battle"
            icon={Icons.Battle}
            imageSrc="https://placehold.co/600x400.png"
            imageAlt="Orbling Battle Scene"
            imageHint="fantasy battle"
          />
          <FeatureCard
            title="Orbling Training & Breeding"
            description="Train your Orblings to unlock new skills and abilities. Breed them to discover powerful new combinations."
            href="/orblings"
            icon={Icons.Orblings}
            imageSrc="https://placehold.co/600x400.png"
            imageAlt="Orblings Training"
            imageHint="cute monsters"
          />
          <FeatureCard
            title="Crafting & Economy"
            description="Gather materials from defeated enemies and craft essential Role Cores to enhance your Orblings."
            href="/crafting"
            icon={Icons.Crafting}
            imageSrc="https://placehold.co/600x400.png"
            imageAlt="Crafting System"
            imageHint="sci-fi workshop"
          />
        </div>
      </section>
    </div>
  );
}
