/** @type {import('next').NextConfig} */
const nextConfig = {
  // native / heavy packages used by the print-file engine stay external to the bundle
  serverExternalPackages: ["sharp", "fontkit"],
  // make sure the font files are shipped with every serverless function that renders artwork
  outputFileTracingIncludes: { "/**/*": ["./public/fonts/**/*"] },
  // konva's node entry optionally requires the native 'canvas' package; the designer only runs in the browser
  webpack: (config) => { config.resolve.alias.canvas = false; return config; },
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
};
export default nextConfig;
