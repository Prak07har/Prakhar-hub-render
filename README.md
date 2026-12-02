# Modern Dark-Mode Live TV / JioTV Streaming Dashboard for Laravel

A production-grade, dark-mode OTT streaming web application built specifically for **Laravel 10/11**, powered by **Blade Templates**, **Tailwind CSS**, **Alpine.js**, and **Shaka Player**.

---

## 📁 Project Structure

```
laravel-livetv-dashboard/
├── app/
│   └── Http/
│       └── Controllers/
│           └── ChannelController.php        # Controller with index() & proxyStream()
├── routes/
│   └── web.php                              # Application web routes
├── resources/
│   ├── css/
│   │   └── app.css                          # Tailwind CSS styling and theme layers
│   ├── js/
│   │   └── app.js                           # Alpine initialization and JS entrypoint
│   └── views/
│       ├── layouts/
│       │   └── app.blade.php                # Master dark-mode glass layout & Shaka CDN
│       ├── components/
│       │   ├── channel-card.blade.php       # Reusable EPG channel card component
│       │   └── player.blade.php             # 16:9 stage with Shaka Player and shimmer
│       └── tv/
│           └── index.blade.php              # Responsive 70/30 OTT streaming interface
├── vite.config.js                           # Vite configuration for Laravel
└── demo-standalone.html                     # Instant zero-setup browser preview file
```

---

## 🎨 Visual Design & Features

1. **Dark Glassmorphism UI**:
   - `bg-zinc-950` deep dark canvas with ambient blur gradients.
   - Micro-borders `border-zinc-800/80` and `backdrop-blur-xl`.
   - Electric violet (`#7c3aed`) and cyan (`#06b6d4`) neon accents.
   - Glowing active channel indicators and live pulsing badges.

2. **Theatrical Stage & Player (`components/player.blade.php`)**:
   - 16:9 responsive aspect ratio for multi-screen sizing.
   - Shaka Player HLS (`.m3u8`) and DASH (`.mpd`) adaptive bitrate streaming.
   - Skeleton shimmer spinner during channel changes.
   - Inactivity auto-hiding overlays for distraction-free watching.
   - On-stage language selector and Laravel proxy switcher.

3. **EPG Channel Drawer & Navigation**:
   - Instant search input (`x-model="search"`) with clean clearing.
   - Category filtering pills (`All`, `Sports`, `Entertainment`, `Movies`, `News`).
   - Dynamic schedule timeline with "Now Playing", "Up Next", and "Later Tonight".
   - Airing progress bars and live viewer counts.

4. **Laravel Backend Integration (`ChannelController.php`)**:
   - `index()`: Passes formatted channels with metadata to Blade.
   - `proxyStream(Request $request)`: Proxies streams with custom `User-Agent`, `Referer`, and `Origin` headers to bypass CORS and anti-hotlinking restrictions.

---

## 🚀 Quick Setup into an Existing Laravel App

1. Copy the files into your Laravel project:
   - `app/Http/Controllers/ChannelController.php`
   - `resources/views/layouts/app.blade.php`
   - `resources/views/components/channel-card.blade.php`
   - `resources/views/components/player.blade.php`
   - `resources/views/tv/index.blade.php`
   - `routes/web.php` (append the routes)

2. Build frontend assets with Vite:
   ```bash
   npm install
   npm run build # or npm run dev
   ```

3. Launch your Laravel server:
   ```bash
   php artisan serve
   ```
   Navigate to `http://127.0.0.1:8000/tv`.

