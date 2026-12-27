import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /*
   * The Docker image (Dockerfile) builds a standalone server: `.next/standalone`
   * holds server.js and only the node_modules it traces, so the image needs no
   * `pnpm install`. Only there: Vercel and local builds keep the default, and
   * on Windows standalone output can need symlink rights.
   */
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  /*
   * Pages that moved. Permanent (308): browsers and search engines remember
   * the new address. Checked before routing and sign-in, so an old link lands
   * on the new page directly.
   */
  async redirects() {
    return [
      // Renamed "MCP" on 2026-12-25 (the page explains Jobak's MCP server).
      { source: "/dashboard/ai-assistants", destination: "/dashboard/mcp", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        /*
         * Country flags are static artwork under `public/flags`, regenerated only
         * when someone runs the countries script. Without this they are served
         * with `max-age=0`, so every repeat visit revalidates all 246 of them.
         *
         * `immutable` means a regenerated flag keeps serving from cache until the
         * year is up — acceptable for flags, but if artwork ever does need to
         * change immediately, rename the files or add a version segment to the
         * path in `flagUrl()`.
         */
        source: "/flags/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
