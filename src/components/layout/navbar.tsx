
"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";

import { Icons } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useDebug } from "@/contexts/DebugContext";

interface NavItem {
  href: string;
  title: string;
  icon: React.ElementType;
}

const navItems: NavItem[] = [
  { href: "/", title: "Home", icon: Icons.Dashboard },
  { href: "/battle", title: "Battle", icon: Icons.Battle },
  { href: "/orblings", title: "Orblings", icon: Icons.Orblings },
  { href: "/crafting", title: "Crafting", icon: Icons.Crafting },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const { isDebugMode, toggleDebugMode } = useDebug();

  const debugToggleIdDesktop = "debug-toggle-desktop";
  const debugToggleIdMobile = "debug-toggle-mobile";
  const debugLabel = isDebugMode ? "Disable Debug Mode (Images ON)" : "Enable Debug Mode (Images OFF)";

  const renderDebugToggle = (id: string, isMobileContext: boolean) => (
    <div className={cn("flex items-center space-x-2", isMobileContext ? "mr-2" : "ml-auto mr-2")}>
      <Label htmlFor={id} title={debugLabel} className="cursor-pointer">
        <Icons.Bug className={cn("h-5 w-5", isDebugMode ? "text-destructive" : "text-muted-foreground")} />
      </Label>
      <Switch
        id={id}
        checked={isDebugMode}
        onCheckedChange={toggleDebugMode}
        aria-label={debugLabel}
      />
    </div>
  );

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 max-w-screen-2xl items-center">
        <Link href="/" className="mr-6 flex items-center space-x-2">
          <Icons.Logo className="h-6 w-6 text-primary" />
          <span className="font-headline text-lg font-bold sm:inline-block">
            Orbling Conquest
          </span>
        </Link>

        <nav className="hidden md:flex flex-1 items-center space-x-4 lg:space-x-6">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "text-sm font-medium transition-colors hover:text-primary",
                pathname === item.href
                  ? "text-primary"
                  : "text-foreground/60"
              )}
            >
              {item.title}
            </Link>
          ))}
        </nav>

        {/* Debug Toggle for Desktop */}
        <div className="ml-auto hidden md:flex items-center">
            {renderDebugToggle(debugToggleIdDesktop, false)}
        </div>


        <div className="flex items-center justify-end md:hidden"> {/* Adjusted md:hidden */}
          {/* Debug Toggle for Mobile */}
          {renderDebugToggle(debugToggleIdMobile, true)}
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle Menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[240px] p-0">
              <div className="p-4">
                <Link href="/" className="flex items-center space-x-2 mb-6" onClick={() => setMobileMenuOpen(false)}>
                  <Icons.Logo className="h-6 w-6 text-primary" />
                  <span className="font-headline text-lg font-bold">
                    Orbling Conquest
                  </span>
                </Link>
              </div>
              <nav className="flex flex-col space-y-2 px-4">
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center space-x-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground",
                      pathname === item.href
                        ? "bg-accent text-accent-foreground"
                        : "text-foreground/80"
                    )}
                  >
                    <item.icon className="h-5 w-5" />
                    <span>{item.title}</span>
                  </Link>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
