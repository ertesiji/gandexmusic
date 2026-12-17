/**
 * Vercel Serverless Function untuk YouTube Data API v3.
 * Menyimpan YOUTUBE_API_KEY secara aman di Environment Variables Vercel
 * sehingga otomatis aktif di semua browser tanpa perlu input manual di frontend.
 *
 * Endpoint:
 * - /api/youtube?action=trending&maxResults=25
 * - /api/youtube?action=search&q=kata_kunci&maxResults=16
 */

module.exports = async function handler(req, res) {
  // Header CORS agar dapat dipanggil dari frontend
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).json({ ok: true });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      ok: false,
      error: 'Environment Variable YOUTUBE_API_KEY belum diatur di Vercel.'
    });
  }

  const action = String(req.query.action || 'search').toLowerCase();
  const q = String(req.query.q || '').trim();
  const maxResults = Math.max(1, Math.min(50, parseInt(req.query.maxResults || '20', 10) || 20));

  try {
    let url = '';
    if (action === 'trending') {
      const trendingQuery = encodeURIComponent(q || 'lagu indonesia terbaru trending');
      url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&regionCode=ID&order=date&maxResults=${maxResults}&q=${trendingQuery}&key=${encodeURIComponent(apiKey)}`;
    } else {
      if (!q) {
        return res.status(400).json({ ok: false, error: "Parameter 'q' wajib diisi untuk pencarian." });
      }
      url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=${maxResults}&q=${encodeURIComponent(q)}&key=${encodeURIComponent(apiKey)}`;
    }

    const ytResp = await fetch(url);
    const data = await ytResp.json();

    if (!ytResp.ok) {
    const cleanText = (s = '') =>
      String(s).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

    const isShort = (title = '') => /#shorts?\b|\/shorts\/|short video/i.test(title);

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

    return res.status(200).json({
      ok: true,
      action,
      count: tracks.length,
      tracks
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err.message || 'Terjadi kesalahan internal server.'
    });
  }
}
