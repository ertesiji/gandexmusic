/**
 * Cloudflare Pages Function untuk YouTube Data API v3.
 * Lokasi file wajib: functions/api/youtube.js
 * Otomatis aktif di endpoint: /api/youtube
 *
 * Cara setting di Cloudflare Pages:
 * 1. Buka Project -> Settings -> Environment Variables
 * 2. Tambahkan variable: YOUTUBE_API_KEY = (API Key YouTube Anda)
 * 3. Save & lakukan Redeploy.
 *
 * Endpoint:
 * - /api/youtube?action=trending&maxResults=25
 * - /api/youtube?action=search&q=kata_kunci&maxResults=16
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8'
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: corsHeaders
  });
}

function cleanText(s = '') {
  return String(s)
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function isShort(title = '') {
  return /#shorts?\b|\/shorts\/|short video/i.test(title);
}

export async function onRequestOptions() {
  return jsonResponse({ ok: true }, 200);
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const apiKey = env.YOUTUBE_API_KEY;

  if (!apiKey) {
    return jsonResponse(
      {
        ok: false,
        error: 'Environment Variable YOUTUBE_API_KEY belum diatur di Cloudflare Pages.'
      },
      500
    );
  }

  const reqUrl = new URL(request.url);
  const action = String(reqUrl.searchParams.get('action') || 'search').toLowerCase();
  const q = String(reqUrl.searchParams.get('q') || '').trim();
  const maxResults = Math.max(
    1,
    Math.min(50, parseInt(reqUrl.searchParams.get('maxResults') || '20', 10) || 20)
  );

  try {
    let url = '';
    if (action === 'trending') {
      const trendingQuery = encodeURIComponent(q || 'lagu indonesia terbaru trending');
      url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&regionCode=ID&order=date&maxResults=${maxResults}&q=${trendingQuery}&key=${encodeURIComponent(apiKey)}`;
    } else {
      if (!q) {
        return jsonResponse(
          { ok: false, error: "Parameter 'q' wajib diisi untuk pencarian." },
          400
        );
      }
      url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=${maxResults}&q=${encodeURIComponent(q)}&key=${encodeURIComponent(apiKey)}`;
    }

    const ytResp = await fetch(url);
    const data = await ytResp.json();

    if (!ytResp.ok) {
      return jsonResponse(
        {
          ok: false,
          error: data.error?.message || 'Gagal mengambil data dari YouTube Data API v3.'
        },
        ytResp.status
      );
    }

    const tracks = (data.items || [])
      .filter(item => item.id?.videoId && item.snippet)
      .map(item => ({
        ytId: item.id.videoId,
        title: cleanText(item.snippet.title || 'Tanpa Judul'),
        artist: cleanText(item.snippet.channelTitle || 'YouTube'),
        channelId: item.snippet.channelId || '',
        genre: action === 'trending' ? 'Trending' : 'Musik',
        duration: '04:05',
        durationSec: 245,
        cover:
          item.snippet.thumbnails?.high?.url ||
          item.snippet.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${item.id.videoId}/hqdefault.jpg`
      }))
      .filter(t => !isShort(t.title));

    return jsonResponse({
      ok: true,
      action,
      count: tracks.length,
      tracks
    });
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: err.message || 'Terjadi kesalahan internal server.'
      },
      500
    );
  }
}
