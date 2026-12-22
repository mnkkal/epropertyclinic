import "server-only";

import { Video } from "lucide-react";
import { getServerEnvironment } from "@/lib/env/server";

type YouTubeSearchResult = {
  id?: { videoId?: string };
  snippet?: { title?: string; channelTitle?: string };
};

type RelatedVideo = { title: string; channel?: string; id?: string };

async function searchVideos(query: string, walkthroughId?: string) {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) return [];

  const url = new URL("https://youtube.googleapis.com/youtube/v3/search");
  url.search = new URLSearchParams({
    part: "snippet",
    type: "video",
    q: `${query} property tour`,
    order: "relevance",
    regionCode: "IN",
    safeSearch: "strict",
    maxResults: "4",
    fields: "items(id/videoId,snippet(title,channelTitle))",
  }).toString();

  try {
    const response = await fetch(url, {
      headers: { "X-Goog-Api-Key": apiKey },
      next: { revalidate: 86_400 },
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) return [];

    const { items = [] } = (await response.json()) as { items?: YouTubeSearchResult[] };
    const videos = new Map<string, RelatedVideo>();
    for (const item of items) {
      const id = item.id?.videoId;
      const title = item.snippet?.title;
      if (typeof id === "string" && /^[\w-]{11}$/.test(id) && id !== walkthroughId && typeof title === "string" && title.trim()) {
        videos.set(id, { id, title, channel: item.snippet?.channelTitle });
      }
    }
    return Array.from(videos.values()).slice(0, 3);
  } catch {
    return [];
  }
}

export default async function RelatedPropertyVideos({
  category,
  locality,
  city,
  purpose = "sale",
  walkthroughId,
}: {
  category: string;
  locality: string;
  city?: string;
  purpose?: "rent" | "sale";
  walkthroughId?: string;
}) {
  const trimmedLocality = locality.trim();
  const trimmedCity = city?.trim();
  if (!category.trim() || !trimmedLocality) return null;

  const location = trimmedCity && !trimmedLocality.toLowerCase().includes(trimmedCity.toLowerCase())
    ? `${trimmedLocality}, ${trimmedCity}`
    : trimmedLocality;
  const query = `${category.trim()} for ${purpose} in ${location}`;

  const mock = getServerEnvironment().environment === "local" || process.env.NODE_ENV === "test";
  const videos: RelatedVideo[] = mock
    ? ["Property walkthrough", "Locality tour", "Buyer guide"].map((topic) => ({
        title: `${topic} · ${query}`,
      }))
    : await searchVideos(query, walkthroughId);
  if (!videos.length) return null;

  return (
    <section className="card-heritage p-5 space-y-3" aria-labelledby="related-property-videos">
      <h2 id="related-property-videos" className="text-base font-black text-[#262A2B] flex items-center gap-2">
        <Video size={18} className="text-[#51A7B0]" aria-hidden="true" />
        Related Property Videos
      </h2>
      {mock && <p className="text-xs font-medium text-[#485051]">Mock recommendations for local testing</p>}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {videos.map(({ id, title, channel }) => (
          <li key={id ?? title} className="overflow-hidden rounded-2xl border border-[#CCE2E5]">
            {id ? (
              <a href={`https://www.youtube.com/watch?v=${id}`} className="block h-full hover:bg-[#EAF6F7]">
                <img
                  src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`}
                  alt=""
                  className="aspect-video w-full object-cover"
                  loading="lazy"
                />
                <div className="p-3">
                  <p className="text-sm font-bold text-[#262A2B]">{title}</p>
                  <p className="mt-1 text-xs text-[#485051]">{channel ? `${channel} · YouTube` : "YouTube"}</p>
                </div>
              </a>
            ) : (
              <>
                <div className="grid aspect-video place-items-center bg-[#EAF6F7] text-[#2B6E76]">
                  <Video size={24} aria-hidden="true" />
                </div>
                <p className="p-3 text-sm font-bold text-[#262A2B]">{title}</p>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
