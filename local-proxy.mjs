import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import WebTorrent from 'webtorrent';
import { fileURLToPath } from 'node:url';

const wtClient = new WebTorrent();
const wtTorrents = new Map();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function buildHeaders(targetUrl, rangeHeader) {
  const headers = new Headers();
  if (targetUrl.hostname.includes('game.playindia.fun')) {
    headers.set('User-Agent', 'Denver1769');
    headers.set('Accept', '*/*');
    headers.set('Connection', 'keep-alive');
  } else {
    headers.set('User-Agent', 'plaYtv/7.1.3 (Linux; Android 11)');
    headers.set('Accept', '*/*');
    headers.set('Connection', 'keep-alive');
    headers.set('Origin', 'https://jiotv.com');
    headers.set('Referer', 'https://jiotv.com/');
  }
  const hdnea = targetUrl.searchParams.get('__hdnea__');
  if (hdnea) headers.set('Cookie', '__hdnea__=' + hdnea);
  if (rangeHeader) headers.set('Range', rangeHeader);
  return headers;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://localhost:${PORT}`);

  if (reqUrl.pathname === '/api/proxy') {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': '*',
      });
      return res.end();
    }

    const target = reqUrl.searchParams.get('url');
    if (!target) {
      res.writeHead(400, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      return res.end(JSON.stringify({ error: 'Missing url parameter' }));
    }

    try {
      let upstreamUrl = new URL(target);
      const range = req.headers.range;
      let response = await fetch(upstreamUrl.toString(), {
        method: req.method,
        headers: buildHeaders(upstreamUrl, range),
        redirect: 'manual',
      });

      if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
        upstreamUrl = new URL(response.headers.get('location'), upstreamUrl);
        response = await fetch(upstreamUrl.toString(), {
          method: req.method,
          headers: buildHeaders(upstreamUrl, range),
          redirect: 'follow',
        });
      }

      const outHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Expose-Headers': '*',
        'X-Final-Url': response.url || upstreamUrl.toString(),
      };
      const ct = response.headers.get('content-type');
      if (ct) outHeaders['Content-Type'] = ct;

      res.writeHead(response.status, outHeaders);
      const buf = Buffer.from(await response.arrayBuffer());
      return res.end(buf);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      return res.end(JSON.stringify({ error: err.message }));
    }
  }

  // WebTorrent API endpoints (free, no account/premium required)
  if (reqUrl.pathname.startsWith('/api/webtor/')) {
    const corsHeaders = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Range',
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      return res.end();
    }

    try {
      if (reqUrl.pathname === '/api/webtor/add' && req.method === 'POST') {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
        const magnet = (body.magnet || '').trim();
        if (!magnet) {
          res.writeHead(400, corsHeaders);
          return res.end(JSON.stringify({ error: 'Missing magnet or infohash' }));
        }

        const torrent = await new Promise((resolve, reject) => {
          const hashMatch = magnet.match(/btih:([a-fA-F0-9]{40}|[a-zA-Z2-7]{32})/i);
          const targetHash = hashMatch ? hashMatch[1].toLowerCase() : magnet.toLowerCase();
          const existing = wtClient.torrents.find(
            (t) => t.magnetURI === magnet || t.infoHash.toLowerCase() === targetHash
          );
          if (existing) {
            if (existing.ready) return resolve(existing);
            existing.once('ready', () => resolve(existing));
            return;
          }
          const t = wtClient.add(magnet);
          const timer = setTimeout(() => reject(new Error('Timed out waiting for torrent metadata (no peers?)')), 45000);
          t.once('ready', () => {
            clearTimeout(timer);
            wtTorrents.set(t.infoHash, t);
            resolve(t);
          });
          t.once('error', (err) => {
            clearTimeout(timer);
            reject(err);
          });
        });

        res.writeHead(200, corsHeaders);
        return res.end(JSON.stringify({ id: torrent.infoHash, name: torrent.name }));
      }

      if (reqUrl.pathname === '/api/webtor/ls') {
        const id = reqUrl.searchParams.get('id');
        const torrent = wtTorrents.get(id) || wtClient.torrents.find((t) => t.infoHash === id);
        if (!torrent) {
          res.writeHead(404, corsHeaders);
          return res.end(JSON.stringify({ error: 'Torrent not found' }));
        }
        const files = torrent.files.map((f) => ({ name: f.name, path: f.path, size: f.length }));
        res.writeHead(200, corsHeaders);
        return res.end(JSON.stringify(files));
      }

      if (reqUrl.pathname === '/api/webtor/url') {
        const id = reqUrl.searchParams.get('id');
        const file = reqUrl.searchParams.get('file');
        if (!id || !file) {
          res.writeHead(400, corsHeaders);
          return res.end(JSON.stringify({ error: 'Missing id or file parameter' }));
        }
        const streamUrl = `/api/webtor/stream?id=${encodeURIComponent(id)}&file=${encodeURIComponent(file)}`;
        res.writeHead(200, corsHeaders);
        return res.end(JSON.stringify({ url: streamUrl }));
      }

      if (reqUrl.pathname === '/api/webtor/stream') {
        const id = reqUrl.searchParams.get('id');
        const filePath = reqUrl.searchParams.get('file');
        const torrent = wtTorrents.get(id) || wtClient.torrents.find((t) => t.infoHash === id);
        if (!torrent) {
          res.writeHead(404);
          return res.end('Torrent not found');
        }
        const file = torrent.files.find((f) => f.path === filePath || f.name === filePath);
        if (!file) {
          res.writeHead(404);
          return res.end('File not found');
        }

        const total = file.length;
        const range = req.headers.range;
        const ext = path.extname(file.name).toLowerCase();
        const mimeMap = {
          '.mp4': 'video/mp4',
          '.mkv': 'video/x-matroska',
          '.webm': 'video/webm',
          '.avi': 'video/x-msvideo',
          '.mp3': 'audio/mpeg',
          '.srt': 'text/plain; charset=utf-8',
        };
        const contentType = mimeMap[ext] || 'application/octet-stream';

        if (range) {
          const parts = range.replace(/bytes=/, '').split('-');
          const start = parseInt(parts[0], 10);
          const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
          const chunkSize = end - start + 1;
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': chunkSize,
            'Content-Type': contentType,
            'Access-Control-Allow-Origin': '*',
          });
          const stream = file.createReadStream({ start, end });
          stream.on('error', () => {});
          req.on('close', () => stream.destroy());
          return stream.pipe(res);
        }

        res.writeHead(200, {
          'Content-Length': total,
          'Accept-Ranges': 'bytes',
          'Content-Type': contentType,
          'Access-Control-Allow-Origin': '*',
        });
        const stream = file.createReadStream();
        stream.on('error', () => {});
        req.on('close', () => stream.destroy());
        return stream.pipe(res);
      }

      res.writeHead(404, corsHeaders);
      return res.end(JSON.stringify({ error: 'Unknown webtor endpoint' }));
    } catch (err) {
      res.writeHead(500, corsHeaders);
      return res.end(JSON.stringify({ error: err.message || 'WebTorrent error' }));
    }
  }

  // Static file server
  const relPath = reqUrl.pathname === '/' ? '/index.html' : reqUrl.pathname;
  const filePath = path.join(__dirname, relPath);
  if (!filePath.startsWith(__dirname) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    return res.end('Not found');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`Local Prakhar-hub server + proxy running at http://localhost:${PORT}`);
});
