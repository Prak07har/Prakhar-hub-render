// Cloudflare Worker Script: Bypass JioTV Mobile CDN (403/450) and allow web playback
export default {
  async fetch(request, env, ctx) {
    // 1. Handle CORS Preflight
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
          "Access-Control-Allow-Headers": "*",
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    const url = new URL(request.url);
    const targetUrl = url.searchParams.get("url");

    if (!targetUrl) {
      return new Response(
        JSON.stringify({ status: "online", message: "Cloudflare JioTV Stream Proxy is active!" }),
        {
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    try {
      const upstream = new URL(targetUrl);

      // 2. Attach authentic JioTV Mobile App headers or PlayIndia headers
      const headers = new Headers();
      if (upstream.hostname.includes("game.playindia.fun")) {
        headers.set("User-Agent", "Denver1769");
        headers.set("Accept", "*/*");
        headers.set("Connection", "keep-alive");
      } else {
        headers.set("User-Agent", "plaYtv/7.1.3 (Linux; Android 11)");
        headers.set("Accept", "*/*");
        headers.set("Connection", "keep-alive");
        headers.set("Origin", "https://jiotv.com");
        headers.set("Referer", "https://jiotv.com/");
      }

      // Forward Range request for video chunks (HLS/DASH)
      const range = request.headers.get("Range");
      if (range) {
        headers.set("Range", range);
      }

      // Forward Akamai token in Cookie header
      const hdnea = upstream.searchParams.get("__hdnea__");
      if (hdnea) {
        headers.set("Cookie", "__hdnea__=" + hdnea);
      }

      // 3. Fetch from JioTV CDN via Cloudflare Edge Network
      const response = await fetch(upstream.toString(), {
        method: request.method,
        headers: headers,
        redirect: "follow",
      });

      // 4. Return stream response with completely open CORS
      const newHeaders = new Headers(response.headers);
      newHeaders.set("Access-Control-Allow-Origin", "*");
      newHeaders.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
      newHeaders.set("Access-Control-Allow-Headers", "*");
      newHeaders.set("Access-Control-Expose-Headers", "*");

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: newHeaders,
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 502,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }
  },
};
