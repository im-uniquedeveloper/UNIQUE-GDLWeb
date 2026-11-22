import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import rehypeAccessibleTables from './tools/rehype-accessible-tables.mjs';

export default defineConfig({
  integrations: [mdx()],
  trailingSlash: 'ignore',
  markdown: {
    // Keeps lesson tables announced as tables and gives their header cells scope.
    rehypePlugins: [rehypeAccessibleTables],
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark-dimmed' },
      defaultColor: false,
      wrap: false,
    },
  },
});
