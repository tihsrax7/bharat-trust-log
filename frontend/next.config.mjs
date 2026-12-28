const dev = process.env.NODE_ENV === "development";

/** Built to plain files, so the API server can host the screens and phones can keep them offline. */
export default {
  ...(dev ? { rewrites: async () => [{ source: "/api/:path*", destination: "http://127.0.0.1:8000/api/:path*" }] } : { output: "export" }),
  trailingSlash: !dev,
  images: { unoptimized: true },
  reactStrictMode: true,
};
