
import { type NextRequest, NextResponse } from 'next/server';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { BaseOrblingSvg } from '@/components/orbling/BaseOrblingSvg';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const widthParam = searchParams.get('width');
  const heightParam = searchParams.get('height');

  const width = widthParam ? parseInt(widthParam, 10) : 256;
  const height = heightParam ? parseInt(heightParam, 10) : 256;

  if (isNaN(width) || isNaN(height) || width <= 0 || height <= 0) {
    return NextResponse.json({ error: 'Invalid width or height parameters' }, { status: 400 });
  }

  try {
    // Ensure BaseOrblingSvg does not have 'use client'
    const svgElement = React.createElement(BaseOrblingSvg, { width, height });
    const svgString = ReactDOMServer.renderToStaticMarkup(svgElement);
    return new NextResponse(svgString, {
      status: 200,
      headers: { 'Content-Type': 'image/svg+xml' },
    });
  } catch (error) {
    console.error("Error generating SVG string in API route:", error);
    return NextResponse.json({ error: 'Failed to generate SVG string' }, { status: 500 });
  }
}
