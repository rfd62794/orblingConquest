
'use client';

import NextImage, { type ImageProps as NextImageProps } from 'next/image';
import { useDebug } from '@/contexts/DebugContext';
import { cn } from '@/lib/utils';

interface ConditionalImageProps extends NextImageProps {
  placeholderWidth?: number;
  placeholderHeight?: number;
}

export function ConditionalImage(props: ConditionalImageProps) {
  const { isDebugMode } = useDebug();
  const {
    placeholderWidth,
    placeholderHeight,
    width: originalWidth,
    height: originalHeight,
    className,
    alt,
    fill,
    ...restForNextImage
  } = props;

  if (isDebugMode) {
    const placeholderStyles: React.CSSProperties = {
      backgroundColor: 'hsl(var(--muted))',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: '0.6rem',
      lineHeight: '1',
      color: 'hsl(var(--muted-foreground))',
      border: '1px dashed hsl(var(--border))',
      overflow: 'hidden',
      textAlign: 'center',
      boxSizing: 'border-box',
    };

    if (fill) {
      // For 'fill' mode, the placeholder should mimic the behavior by taking up the parent's relative space.
      // The parent component usually needs `position: relative`.
      placeholderStyles.position = 'absolute';
      placeholderStyles.top = 0;
      placeholderStyles.left = 0;
      placeholderStyles.right = 0;
      placeholderStyles.bottom = 0;
      placeholderStyles.width = '100%';
      placeholderStyles.height = '100%';
    } else {
      placeholderStyles.width = typeof originalWidth === 'number' ? `${originalWidth}px` : 'auto';
      placeholderStyles.height = typeof originalHeight === 'number' ? `${originalHeight}px` : 'auto';
      // Fallback for non-fill if dimensions are not clearly numbers
      if (placeholderStyles.width === 'auto' && placeholderStyles.height === 'auto') {
        placeholderStyles.width = '50px'; // Default small square
        placeholderStyles.height = '50px';
      }
       if (typeof originalWidth === 'number' && placeholderStyles.maxWidth === undefined) {
        placeholderStyles.maxWidth = `${originalWidth}px`;
      }
    }

    return (
      <div style={placeholderStyles} className={cn("rounded-sm", className)}>
        <span>IMG OFF</span>
        {alt && <span style={{ marginTop: '2px', fontSize: '0.5rem', maxWidth: '90%' }}>({alt})</span>}
      </div>
    );
  }

  const imageProps: Partial<NextImageProps> = { ...restForNextImage, alt };
  
  if (className) {
    imageProps.className = className;
  }

  if (fill) {
    imageProps.fill = true;
    // objectFit is often used with fill, pass it if present in restForNextImage
  } else {
    // For non-fill, width and height are required (or inferred from static import)
    if (typeof originalWidth === 'number') {
      imageProps.width = originalWidth;
    }
    if (typeof originalHeight === 'number') {
      imageProps.height = originalHeight;
    }
  }

  // It's crucial that NextImage receives props in the shape it expects.
  // The 'as NextImageProps' assertion is used because we've dynamically built the props.
  return <NextImage {...imageProps as NextImageProps} />;
}
