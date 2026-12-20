import type { NextConfig } from 'next';

// A static site (the out/ folder after `npm run build`), served by AWS Amplify Hosting.
// Sign-in is Firebase; data comes from the TogetherPlan API (NEXT_PUBLIC_API_URL).
const nextConfig: NextConfig = {
  output: 'export',
  // /checklist/ is written as checklist/index.html, which static hosting serves without rules.
  trailingSlash: true,
  // A static export has no image server.
  images: { unoptimized: true },
};

export default nextConfig;
