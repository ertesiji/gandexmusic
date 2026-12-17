
Vercel Serverless Function untuk pencarian musik via YouTube Music.
Endpoint: /api/ytmusic?q=kata_kunci&limit=16
Catatan:
- Pastikan file `requirements.txt` ada di root repositori GitHub Anda.
- Untuk akun pribadi/playlist, simpan header/cookie di Environment Variables Vercel
  (jangan pernah menaruh cookie rahasia di dalam index.html publik).
"""

from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import json
import os

try:
    from ytmusicapi import YTMusic
except ImportError:
    YTMusic = None


def format_track(item):
    """Ubah format respons ytmusicapi ke format track aplikasi Gandex."""
    video_id = item.get("videoId")
    if not video_id:
        return None

    artists = item.get("artists") or []
    artist_name = ", ".join(a.get("name", "") for a in artists if a.get("name")) or "YouTube Music"
    thumbnails = item.get("thumbnails") or []
    cover_url = thumbnails[-1].get("url") if thumbnails else f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
    duration = item.get("duration") or "04:00"
    duration_sec = item.get("duration_seconds") or 0

    return {
        "ytId": video_id,
        "title": item.get("title") or "Tanpa Judul",
        "artist": artist_name,
        "channelId": artists[0].get("id", "") if artists else "",
        "genre": "Musik",
        "duration": duration,
        "durationSec": duration_sec,
        "cover": cover_url,
    }


class handler(BaseHTTPRequestHandler):
    def _send_json(self, status_code, payload):
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        # Header CORS agar bisa dipanggil dari index.html
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(json.dumps(payload, ensure_ascii=False).encode("utf-8"))

    def do_OPTIONS(self):
        self._send_json(200, {"ok": True})

    def do_GET(self):
        if YTMusic is None:
            self._send_json(500, {"ok": False, "error": "Library ytmusicapi belum terpasang di Vercel."})
            return

        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)
        action = (params.get("action") or ["search"])[0].strip().lower()
        query = (params.get("q") or [""])[0].strip()
        try:
            limit = max(1, min(40, int((params.get("limit") or ["16"])[0])))
        except ValueError:
            limit = 16

        if action != "trending" and not query:
            self._send_json(400, {"ok": False, "error": "Parameter 'q' wajib diisi untuk pencarian."})
            return

        try:
            # Mode publik (tanpa login). Jika memakai auth, set env var YTMUSIC_AUTH_JSON di Vercel.
            auth_json = os.environ.get("YTMUSIC_AUTH_JSON")
            ytm = YTMusic(json.loads(auth_json)) if auth_json else YTMusic()

            tracks = []
            if action == "trending":
                # Ambil lagu terbaru & trending Indonesia
                raw_results = ytm.search("lagu indonesia terbaru trending 2026", filter="songs", limit=limit)
                for item in raw_results:
                    formatted = format_track(item)
                    if formatted:
                        tracks.append(formatted)
                self._send_json(200, {
                    "ok": True,
                    "action": "trending",
                    "count": len(tracks),
                    "tracks": tracks
                })
                return

            raw_results = ytm.search(query, filter="songs", limit=limit)
            for item in raw_results:
                formatted = format_track(item)
                if formatted:
                    tracks.append(formatted)

            self._send_json(200, {
                "ok": True,
                "action": "search",
                "query": query,
                "count": len(tracks),
                "tracks": tracks
            })
        except Exception as exc:
            self._send_json(500, {
                "ok": False,
                "error": str(exc)
            })
