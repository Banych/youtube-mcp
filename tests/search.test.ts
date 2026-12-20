import { describe, expect, it } from "vitest";
import { detailsUrl, searchUrl, searchVideos } from "../lib/youtube-api";
import { fakeFetch } from "./fixtures";

const KEY = "AIza-test-key-123";
const CH = "UCaaaaaaaaaaaaaaaaaaaaaa";

/** Shaped like GET /youtube/v3/search?part=snippet&type=video. */
const SEARCH = JSON.stringify({
  items: [
    { id: { kind: "youtube#video", videoId: "vidLong0001" }, snippet: { publishedAt: "2026-12-18T10:00:00Z", channelId: CH, title: "Tom &amp; Jerry&#39;s dovetails", description: "Hand tools only", channelTitle: "Wood &amp; Co" } },
    { id: { kind: "youtube#video", videoId: "vidShort001" }, snippet: { publishedAt: "2026-12-18T11:00:00Z", channelId: CH, title: "Quick tip", description: "", channelTitle: "Wood &amp; Co" } },
    { id: { kind: "youtube#channel", channelId: CH }, snippet: { title: "not a video" } },
  ],
});
const sized = (id: string, duration: string, w: number, h: number, views: string) => ({
  id,
  contentDetails: { duration },
  statistics: { viewCount: views },
  player: { embedWidth: String(w), embedHeight: String(h) },
});
const DETAILS = JSON.stringify({ items: [sized("vidLong0001", "PT21M30S", 480, 270, "12345"), sized("vidShort001", "PT40S", 270, 480, "9")] });

describe("searchVideos", () => {
  const opts = { query: "dovetail box", publishedAfter: "2026-12-13T00:00:00Z", duration: "medium" as const, max: 5 };

  it("builds the search with the key in a header, never in the URL", async () => {
    const { fetch, calls } = fakeFetch({ [searchUrl(opts)]: SEARCH, [detailsUrl(["vidLong0001", "vidShort001"])]: DETAILS });
    await searchVideos(opts, KEY, { fetch });
    const q = new URL(calls[0].url).searchParams;
    expect([q.get("q"), q.get("type"), q.get("videoDuration"), q.get("maxResults"), q.get("publishedAfter")]).toEqual([
      "dovetail box", "video", "medium", "5", "2026-12-13T00:00:00.000Z",
    ]);
    expect(calls.every((c) => c.headers.get("x-goog-api-key") === KEY && !c.url.includes(KEY))).toBe(true);
  });

  it("drops Shorts and non-videos, decodes entities, adds length and views", async () => {
    const { fetch } = fakeFetch({ [searchUrl(opts)]: SEARCH, [detailsUrl(["vidLong0001", "vidShort001"])]: DETAILS });
    const found = await searchVideos(opts, KEY, { fetch });
    expect(found.map((v) => [v.id, v.title, v.channelTitle, v.seconds, v.views])).toEqual([
      ["vidLong0001", "Tom & Jerry's dovetails", "Wood & Co", 1290, 12345],
    ]);
  });

  it("keeps results without length when the details call fails", async () => {
    const { fetch } = fakeFetch({ [searchUrl(opts)]: SEARCH, [detailsUrl(["vidLong0001", "vidShort001"])]: 500 });
    const found = await searchVideos(opts, KEY, { fetch, retryDelaysMs: [] });
    expect(found.map((v) => [v.id, v.seconds])).toEqual([["vidLong0001", null], ["vidShort001", null]]);
  });

  it("caps maxResults at SEARCH_MAX", () => {
    expect(new URL(searchUrl({ query: "x", max: 99 })).searchParams.get("maxResults")).toBe("15");
  });
});
