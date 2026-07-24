import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

import { ENTRIES } from "@/data/entries";
import { PLATFORM_LABEL } from "@/types/registry";
import {
  buildPlatformPage,
  findPlatformPageDefinition,
  getPlatformPageDefinitions,
} from "@/lib/platform-pages";
import { repoRoot } from "./helpers/registry-fixtures";

describe("platform-pages re-export surface", () => {
  it("keeps the public import path wired to the extracted lib", () => {
    expect(getPlatformPageDefinitions()).toHaveLength(6);
    const claude = findPlatformPageDefinition("claude");
    expect(claude?.platform).toBe("Claude");
    const page = buildPlatformPage(claude!, [
      {
        category: "skills",
        slug: "demo",
        title: "Demo",
        description: "Demo skill",
      } as const,
    ]);
    expect(page.count).toBe(1);
    expect(page.feedUrl).toContain("/data/feeds/platforms/");
  });
});

describe("platform hub thin-content policy (#5537)", () => {
  it("guards for.$platform head() with the shared noindex threshold", () => {
    const source = fs.readFileSync(
      path.join(repoRoot, "apps/web/src/routes/for.$platform.tsx"),
      "utf8",
    );
    expect(source).toContain(
      '...(entries.length < 2 ? [{ name: "robots", content: "noindex, follow" }] : [])',
    );
  });

  it("sitemap platform hubs match the >=2 entry threshold used by the route", () => {
    const platformCounts = new Map<string, number>();
    for (const entry of ENTRIES) {
      for (const platform of entry.platforms ?? []) {
        platformCounts.set(platform, (platformCounts.get(platform) ?? 0) + 1);
      }
    }
    const indexable = Object.keys(PLATFORM_LABEL).filter(
      (platform) => (platformCounts.get(platform) ?? 0) >= 2,
    );
    const thin = Object.keys(PLATFORM_LABEL).filter(
      (platform) => (platformCounts.get(platform) ?? 0) < 2,
    );

    // Fat hubs stay advertised; thin ones (0–1 entries) must not.
    expect(indexable.length).toBeGreaterThan(0);
    for (const platform of indexable) {
      expect(platformCounts.get(platform) ?? 0).toBeGreaterThanOrEqual(2);
    }
    for (const platform of thin) {
      expect(platformCounts.get(platform) ?? 0).toBeLessThan(2);
    }

    const sitemap = fs.readFileSync(
      path.join(repoRoot, "apps/web/src/routes/sitemap[.]xml.ts"),
      "utf8",
    );
    expect(sitemap).toContain(
      "platformHubPaths.map((platform) => urlItem(`/for/${platform}`",
    );
    // Unconditional PLATFORM_LABEL advertisement for /for/$platform is gone.
    expect(sitemap).not.toMatch(
      /Object\.keys\(PLATFORM_LABEL\)\.map\(\(platform\) => urlItem\(`\/for\/\$\{platform\}`/,
    );
  });
});
