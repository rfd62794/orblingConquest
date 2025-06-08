import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  titleClassName?: string;
  descriptionClassName?: string;
}

export function PageHeader({ title, description, className, titleClassName, descriptionClassName, ...props }: PageHeaderProps) {
  return (
    <div className={cn('mb-8 text-center md:text-left', className)} {...props}>
      <h1 className={cn('font-headline text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl', titleClassName)}>
        {title}
      </h1>
      {description && (
        <p className={cn('mt-3 text-lg text-muted-foreground sm:text-xl', descriptionClassName)}>
          {description}
        </p>
      )}
    </div>
  );
}
