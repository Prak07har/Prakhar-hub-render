import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import WebTorrent from 'webtorrent';
import mysql from 'mysql2/promise';
import { fileURLToPath } from 'node:url';

const wtClient = new WebTorrent({
  dht: false,
  lsd: false,
  utp: false,
  maxConns: 40,
});
const wtTorrents = new Map();

let dbPool = null;
async function getDbPool() {
  if (dbPool) return dbPool;
  const dbName = process.env.MYSQL_DATABASE || 'prakhar_hub';
  if (process.env.DATABASE_URL) {
    dbPool = mysql.createPool(process.env.DATABASE_URL);
  } else {
    const baseCfg = {
      host: process.env.MYSQL_HOST || '127.0.0.1',
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD ?? '',
    };
    const conn = await mysql.createConnection(baseCfg);
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName.replace(/`/g, '')}\``);
    await conn.end();
    dbPool = mysql.createPool({ ...baseCfg, database: dbName, waitForConnections: true, connectionLimit: 10 });
  }
  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS saved_magnets (
      id VARCHAR(64) PRIMARY KEY,
      tmdbId VARCHAR(64) DEFAULT '',
      title VARCHAR(255) NOT NULL,
      magnet TEXT NOT NULL,
      file VARCHAR(512) DEFAULT '',
      updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
  return dbPool;
}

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
          const timer = setTimeout(() => {
            try { t.destroy(); } catch {}
            reject(new Error('Timed out waiting for torrent metadata after 2 minutes (no active seeders/peers found).'));
          }, 120000);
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
        let torrent = wtTorrents.get(id) || wtClient.torrents.find((t) => t.infoHash === id);
        if (!torrent && id) {
          torrent = await new Promise((resolve, reject) => {
            const t = wtClient.add(id);
            const timer = setTimeout(() => reject(new Error('Torrent not found / timed out')), 60000);
            t.once('ready', () => { clearTimeout(timer); wtTorrents.set(t.infoHash, t); resolve(t); });
            t.once('error', (err) => { clearTimeout(timer); reject(err); });
          }).catch(() => null);
        }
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

        if (req.method === 'HEAD') {
          res.writeHead(200, {
            'Content-Length': total,
            'Accept-Ranges': 'bytes',
            'Content-Type': contentType,
            'Access-Control-Allow-Origin': '*',
          });
          return res.end();
        }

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

  // Saved Magnets API (/api/magnets) backed by MySQL
  if (reqUrl.pathname === '/api/magnets') {
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Content-Type': 'application/json',
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      return res.end();
    }

    try {
      const pool = await getDbPool();

      if (req.method === 'GET') {
        const [items] = await pool.query('SELECT id, tmdbId, title, magnet, file, updatedAt FROM saved_magnets ORDER BY updatedAt DESC');
        const tmdbId = reqUrl.searchParams.get('tmdbId');
        const title = (reqUrl.searchParams.get('title') || '').trim().toLowerCase();
        if (tmdbId || title) {
          const match = items.find((m) =>
            (tmdbId && String(m.tmdbId) === String(tmdbId)) ||
            (title && m.title && m.title.trim().toLowerCase() === title)
          );
          res.writeHead(200, corsHeaders);
          return res.end(JSON.stringify({ item: match || null, items }));
        }
        res.writeHead(200, corsHeaders);
        return res.end(JSON.stringify({ items }));
      }

      if (req.method === 'POST') {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
        const magnet = (body.magnet || '').trim();
        if (!magnet) {
          res.writeHead(400, corsHeaders);
          return res.end(JSON.stringify({ error: 'Missing magnet link' }));
        }
        const tmdbId = body.tmdbId ? String(body.tmdbId).trim() : '';
        const title = (body.title || '').trim() || 'Untitled Movie';
        const file = (body.file || '').trim();

        const [existing] = await pool.query(
          'SELECT id FROM saved_magnets WHERE (tmdbId != "" AND tmdbId = ?) OR magnet = ? LIMIT 1',
          [tmdbId, magnet]
        );
        const id = existing.length > 0
          ? existing[0].id
          : Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

        if (existing.length > 0) {
          await pool.query(
            'UPDATE saved_magnets SET tmdbId = ?, title = ?, magnet = ?, file = ? WHERE id = ?',
            [tmdbId, title, magnet, file, id]
          );
        } else {
          await pool.query(
            'INSERT INTO saved_magnets (id, tmdbId, title, magnet, file) VALUES (?, ?, ?, ?, ?)',
            [id, tmdbId, title, magnet, file]
          );
        }

        const [items] = await pool.query('SELECT id, tmdbId, title, magnet, file, updatedAt FROM saved_magnets ORDER BY updatedAt DESC');
        const item = items.find((m) => m.id === id) || { id, tmdbId, title, magnet, file };
        res.writeHead(200, corsHeaders);
        return res.end(JSON.stringify({ ok: true, item, items }));
      }

      if (req.method === 'DELETE') {
        const id = reqUrl.searchParams.get('id');
        if (!id) {
          res.writeHead(400, corsHeaders);
          return res.end(JSON.stringify({ error: 'Missing id' }));
        }
        await pool.query('DELETE FROM saved_magnets WHERE id = ?', [id]);
        const [items] = await pool.query('SELECT id, tmdbId, title, magnet, file, updatedAt FROM saved_magnets ORDER BY updatedAt DESC');
        res.writeHead(200, corsHeaders);
        return res.end(JSON.stringify({ ok: true, items }));
      }

      res.writeHead(405, corsHeaders);
      return res.end(JSON.stringify({ error: 'Method not allowed' }));
    } catch (err) {
      res.writeHead(500, corsHeaders);
      return res.end(JSON.stringify({ error: err.message || 'MySQL error' }));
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
