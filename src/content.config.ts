import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// One MDX file per roadmap topic: src/content/lessons/{stage-id}/{topic-slug}.mdx
const lessons = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/content/lessons' }),
  schema: z.object({
    topic: z.string(), // full roadmap ID, e.g. "stage-01-csharp/variables-types"
    minutes: z.number(),
    description: z.string(),
    // Optional (opt-in per lesson): shows a difficulty badge and the course chapter in the header.
    level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  }),
});

export const collections = { lessons };
