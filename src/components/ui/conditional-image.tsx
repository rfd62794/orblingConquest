
'use client';

import NextImage, { type ImageProps as NextImageProps } from 'next/image';
import { useDebug } from '@/contexts/DebugContext';
import { cn } from '@/lib/utils';

interface ConditionalImageProps extends NextImageProps {
  // placeholderWidth and placeholderHeight are no longer used for the text-only placeholder
}

export function ConditionalImage(props: ConditionalImageProps) {
  const { isDebugMode } = useDebug();
  const {
    className,
    alt,
    fill, // Ensure fill is extracted to avoid passing it to the span if not needed
    width: originalWidth, // Ensure originalWidth is extracted
    height: originalHeight, // Ensure originalHeight is extracted
    // All other NextImageProps (like src, priority, quality, etc.) are in restForNextImage
    ...restForNextImage 
  } = props;

  if (isDebugMode) {
    if (alt) {
      // Apply the original className to the span.
      // This helps if className contains layout styles like margin, padding, or display.
      // Added a data attribute for easier debugging/styling if needed.
      return <span className={className} data-debug-placeholder="alt-text-only">{alt}</span>;
    }
    // If no alt text, render nothing.
    return null; 
  }

  // Original logic for rendering NextImage
  // Reconstruct imageProps ensuring all necessary props are included.
  const imageProps: NextImageProps = {
    ...restForNextImage, // Contains src, priority, quality, etc.
    alt: alt || "", // NextImage requires alt, provide empty string if original alt is undefined
    className,
  };

  if (fill) {
    imageProps.fill = true;
    // objectFit (passed via style={objectFit: ...}) should be in restForNextImage if used.
    // Or handle style prop explicitly if needed.
  } else {
    // For non-fill, width and height are required (or inferred from static import)
    // Ensure these are numbers if not fill.
    imageProps.width = Number(originalWidth);
    imageProps.height = Number(originalHeight);
  }
  
  return <NextImage {...imageProps} />;
}
