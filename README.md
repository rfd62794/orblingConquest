# Orbling Conquest

A creature-collecting browser game prototype built with Next.js, set on an alien planet where you raise and battle creatures called Orblings.

## What it does

The app has pages for your Orblings, turn-based battles, crafting, exploring and the story. Orblings are drawn as SVG. The design documents in `docs/` describe the intended game: 3v3 party battles, XP and skill unlocks, breeding with stat inheritance, and crafting Role Cores from enemy drops. Not all of that is built.

It uses Genkit with Google's Gemini model for its AI features, and Firebase App Hosting (`apphosting.yaml`).

## Run

```
npm install
npm run dev
```

Other scripts: `npm run build`, `npm start`, `npm run lint`, `npm run typecheck`, and `npm run genkit:dev` for the Genkit tools. The AI features need your own Google AI API key in the environment.

## Status

Archived on GitHub. It was started from the Firebase Studio Next.js starter.

## License

MIT. Copyright (c) Robert Floyd Dugger (RFD IT Services). See `LICENSE`.
