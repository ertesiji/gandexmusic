# GandexMusic

GandexMusic is served on Cloudflare at https://music.royaltech.biz.id.

## Cloudflare deployment

- Website Worker: `gandexmusic` (existing static site; UI files remain unchanged).
- API Worker: `gandexmusic-api` (source: `cloudflare/api-worker.js`).
- API route: `music.royaltech.biz.id/api/*` -> `gandexmusic-api`.
- Frontend requests `/api/youtube`, so the existing UI does not need endpoint changes.

## YouTube Data API v3 secret

In Cloudflare Dashboard open **Workers & Pages → gandexmusic-api → Settings → Variables and Secrets → Add**.

Create a **Secret** with:
- Variable name: `YOUTUBE_API_KEY`
- Value: your YouTube Data API v3 key

Do not put the key in GitHub or in `index.html`.

## API endpoints

- Trending: `/api/youtube?action=trending&maxResults=25`
- Search: `/api/youtube?action=search&q=artist%20song&maxResults=16`

The API returns the `{ ok, action, count, tracks }` structure expected by the current frontend. It filters Shorts and keeps the existing track fields.
