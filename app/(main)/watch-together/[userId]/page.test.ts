import { describe, expect, it, vi } from "vitest";

const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`);
});
vi.mock("next/navigation", () => ({ redirect }));

import WatchTogetherRedirect from "./page";
import { whatToWatchWith } from "@/lib/watchWith";

describe("/watch-together/[userId]", () => {
  it("redirects to What to Watch with the friend selected", async () => {
    await expect(WatchTogetherRedirect({ params: Promise.resolve({ userId: "abc123" }) })).rejects.toThrow(
      "NEXT_REDIRECT /what-to-watch?with=abc123"
    );
    expect(redirect).toHaveBeenCalledWith("/what-to-watch?with=abc123");
  });

  it("encodes the id so it can't add query parameters", () => {
    expect(whatToWatchWith("a&b=c d")).toBe("/what-to-watch?with=a%26b%3Dc%20d");
  });
});
