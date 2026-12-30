// Vite embeds the same catalogs for web, file:// and mobile builds.
export const catalogText = Object.values(
  import.meta.glob('./locales/*.lino', {
    query: '?raw',
    import: 'default',
    eager: true,
  })
).join('\n');
