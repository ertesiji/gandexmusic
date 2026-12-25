const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

function json(payload, status = 200, extra = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS, ...extra }
  });
}

function cleanText(value = "") {
  return String(value)
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function isShort(title = "") {
  return /#shorts?\b|short video/i.test(title);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return json({ ok: true });
    if (request.method !== "GET") return json({ ok: false, error: "Metode tidak diizinkan." }, 405);
    if (url.pathname !== "/api/youtube" && url.pathname !== "/api/youtube/") {
      return json({ ok: false, error: "Endpoint tidak ditemukan." }, 404);
    }

    const apiKey = env.YOUTUBE_API_KEY;
    if (!apiKey) {
      return json({
        ok: false,
        error: "Secret YOUTUBE_API_KEY belum dipasang pada Worker gandexmusic-api."
      }, 503);
    }

    const action = String(url.searchParams.get("action") || "search").toLowerCase();
    const query = String(url.searchParams.get("q") || "").trim();
    const maxResults = Math.max(1, Math.min(50, Number.parseInt(url.searchParams.get("maxResults") || "20", 10) || 20));

    if (action === "channel") {
      const channel = String(url.searchParams.get("channel") || "").trim();
      if (!channel) return json({ ok: false, error: "Parameter channel wajib diisi." }, 400);
      try {
        const isChannelId = /^UC[A-Za-z0-9_-]{22}$/.test(channel);
        const lookup = new URLSearchParams({
          part: "snippet,brandingSettings,statistics",
          key: apiKey
        });
        if (isChannelId) lookup.set("id", channel);
        else lookup.set("forHandle", channel.replace(/^@/, ""));
        const ytResponse = await fetch("https://www.googleapis.com/youtube/v3/channels?" + lookup.toString(), {
          headers: { "Accept": "application/json" }
        });
        const data = await ytResponse.json();
        if (!ytResponse.ok) {
          return json({ ok: false, error: data?.error?.message || "Gagal mengambil profil channel YouTube." }, ytResponse.status);
        }
        const item = data.items?.[0];
        if (!item) return json({ ok: false, error: "Channel YouTube tidak ditemukan. Gunakan Channel ID atau handle yang benar." }, 404);
        const snippet = item.snippet || {};
        const thumbnails = snippet.thumbnails || {};
        let banner = item.brandingSettings?.image?.bannerExternalUrl || "";
        // Jika channel tidak memiliki banner resmi, gunakan thumbnail video terbaru sebagai visual pengganti.
        if (!banner) {
          try {
            const search = new URLSearchParams({
              part: "snippet", channelId: item.id, type: "video",
              order: "date", maxResults: "1", key: apiKey
            });
            const latestResponse = await fetch("https://www.googleapis.com/youtube/v3/search?" + search.toString());
            const latest = await latestResponse.json();
            const latestThumbs = latest.items?.[0]?.snippet?.thumbnails || {};
            banner = latestThumbs.maxres?.url || latestThumbs.high?.url || latestThumbs.medium?.url || "";
          } catch (_) {}
        }
        const count = Number(item.statistics?.subscriberCount || 0);
        const subscribers = count >= 1000000 ? (count / 1000000).toFixed(1).replace(/\.0$/, "") + "M"
          : count >= 1000 ? (count / 1000).toFixed(1).replace(/\.0$/, "") + "K" : String(count || "-");
        return json({
          ok: true,
          channel: {
            id: item.id,
            title: cleanText(snippet.title || ""),
            description: cleanText(snippet.description || ""),
            avatar: thumbnails.high?.url || thumbnails.medium?.url || thumbnails.default?.url || "",
            banner,
            subscribers
          }
        }, 200, { "Cache-Control": "public, max-age=21600" });
      } catch (error) {
        return json({ ok: false, error: error?.message || "Gagal mengambil metadata channel." }, 502);
      }
    }

    if (!["search", "trending"].includes(action)) {
      return json({ ok: false, error: "Action harus search, trending, atau channel." }, 400);
    }
    if (action === "search" && !query) {
      return json({ ok: false, error: "Parameter 'q' wajib diisi untuk pencarian." }, 400);
    }

    const params = new URLSearchParams({
      part: "snippet",
      type: "video",
      videoCategoryId: "10",
      maxResults: String(maxResults),
      key: apiKey
    });

    if (action === "trending") {
      params.set("regionCode", "ID");
      params.set("order", "date");
      params.set("q", query || "lagu indonesia terbaru trending");
    } else {
      params.set("q", query);
    }

    try {
      const ytResponse = await fetch("https://www.googleapis.com/youtube/v3/search?" + params.toString(), {
        headers: { "Accept": "application/json" }
      });
      const data = await ytResponse.json();

      if (!ytResponse.ok) {
        const message = data?.error?.message || "Gagal mengambil data dari YouTube Data API v3.";
        return json({ ok: false, error: message }, ytResponse.status);
      }

      const tracks = (data.items || [])
        .filter(item => item?.id?.videoId && item?.snippet)
        .map(item => ({
          ytId: item.id.videoId,
          title: cleanText(item.snippet.title || "Tanpa Judul"),
          artist: cleanText(item.snippet.channelTitle || "YouTube"),
          channelId: item.snippet.channelId || "",
          genre: action === "trending" ? "Trending" : "Musik",
          duration: "04:05",
          durationSec: 245,
          cover: item.snippet.thumbnails?.high?.url ||
            item.snippet.thumbnails?.medium?.url ||
            `https://i.ytimg.com/vi/${item.id.videoId}/hqdefault.jpg`
        }))
        .filter(track => !isShort(track.title));

      return json({ ok: true, action, count: tracks.length, tracks });
    } catch (error) {
      return json({ ok: false, error: error?.message || "Terjadi kesalahan internal server." }, 502);
    }
  }
};
