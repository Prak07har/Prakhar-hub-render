// Vercel Serverless Edge Proxy for JioTV MPD & Media Segments
export const config = {
  runtime: 'edge', // Fast global edge execution
};

export default async function handler(request) {
  // Handle CORS preflight requests
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Max-Age': '86400',
      },
    });
  }

  const { searchParams } = new URL(request.url);
  const targetUrl = searchParams.get('url');

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'Missing target url parameter' }), {
      status: 400,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  try {
    const upstreamUrl = new URL(targetUrl);
    
    // Construct spoofed headers mimicking the official JioTV Mobile Client or PlayIndia Client
    const upstreamHeaders = new Headers();
    if (upstreamUrl.hostname.includes('game.playindia.fun')) {
      upstreamHeaders.set('User-Agent', 'Denver1769');
      upstreamHeaders.set('Accept', '*/*');
      upstreamHeaders.set('Connection', 'keep-alive');
    } else {
      upstreamHeaders.set('User-Agent', 'plaYtv/7.1.3 (Linux; Android 11)');
      upstreamHeaders.set('Accept', '*/*');
      upstreamHeaders.set('Accept-Encoding', 'gzip, deflate');
      upstreamHeaders.set('Connection', 'keep-alive');
      upstreamHeaders.set('Origin', 'https://jiotv.com');
      upstreamHeaders.set('Referer', 'https://jiotv.com/');
    }

    // Pass __hdnea__ as Cookie header if present in search params or targetUrl
    const hdnea = upstreamUrl.searchParams.get('__hdnea__');
    if (hdnea) {
      upstreamHeaders.set('Cookie', '__hdnea__=' + hdnea);
    }

    // Pass through Range header for video chunk streaming
    const rangeHeader = request.headers.get('Range');
    if (rangeHeader) {
      upstreamHeaders.set('Range', rangeHeader);
    }

    // Fetch upstream stream segment/manifest (handle redirects manually so JioTV CDN gets JioTV headers, not Denver1769)
    let response = await fetch(upstreamUrl.toString(), {
      method: request.method,
      headers: upstreamHeaders,
      redirect: 'manual',
    });

    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      const redirectedUrl = new URL(response.headers.get('location'), upstreamUrl);
      const redirectHeaders = new Headers();
      redirectHeaders.set('User-Agent', 'plaYtv/7.1.3 (Linux; Android 11)');
      redirectHeaders.set('Accept', '*/*');
      redirectHeaders.set('Connection', 'keep-alive');
      redirectHeaders.set('Origin', 'https://jiotv.com');
      redirectHeaders.set('Referer', 'https://jiotv.com/');
      const redirHdnea = redirectedUrl.searchParams.get('__hdnea__');
      if (redirHdnea) {
        redirectHeaders.set('Cookie', '__hdnea__=' + redirHdnea);
      }
      if (rangeHeader) {
        redirectHeaders.set('Range', rangeHeader);
      }
      response = await fetch(redirectedUrl.toString(), {
        method: request.method,
        headers: redirectHeaders,
        redirect: 'follow',
      });
    }

    // Copy response headers and apply open CORS headers
    const responseHeaders = new Headers();
    response.headers.forEach((value, key) => {
      // Skip restrictive headers
      const lower = key.toLowerCase();
      if (!['access-control-allow-origin', 'access-control-allow-credentials', 'content-security-policy', 'x-frame-options'].includes(lower)) {
        responseHeaders.set(key, value);
      }
    });

    responseHeaders.set('Access-Control-Allow-Origin', '*');
    responseHeaders.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    responseHeaders.set('Access-Control-Allow-Headers', '*');
    responseHeaders.set('Access-Control-Expose-Headers', '*');
    if (response.url) {
      responseHeaders.set('X-Final-Url', response.url);
    }

    // Return piped response stream
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Proxy request failed', details: err.message }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }
}
