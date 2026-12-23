import { defineCloudflareConfig } from "@opennextjs/cloudflare";

const config = defineCloudflareConfig();

export default {
  ...config,
  functions: {
    analyze: {
      runtime: "edge",
      routes: ["app/api/analyze/route"],
      patterns: ["/api/analyze"],
      override: {
        wrapper: "cloudflare-edge",
        converter: "edge"
      }
    }
  }
};
