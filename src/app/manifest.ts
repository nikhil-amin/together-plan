import type { MetadataRoute } from 'next';

// Written once at build time (the site is a static export), as /manifest.webmanifest.
export const dynamic = 'force-static';

// Lets phones add TogetherPlan to the home screen with its own icon and name.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TogetherPlan',
    short_name: 'TogetherPlan',
    description: 'Plan your big day, together.',
    start_url: '/',
    display: 'standalone',
    background_color: '#FBF7F4',
    theme_color: '#FBF7F4',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
