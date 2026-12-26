const config = {
  output: "standalone",
  devIndicators: false,
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/api/v1/:path*",
          destination:
            (process.env.API_ORIGIN || "http://127.0.0.1:8080") +
            "/api/v1/:path*",
        },
      ],
    };
  },
};
export default config;
