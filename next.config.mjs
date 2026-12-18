/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  // Original WordPress URLs end with a trailing slash; keep them exact.
  skipTrailingSlashRedirect: true,
};
export default nextConfig;
