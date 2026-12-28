# 01 Deploy the SEO changes and check the 404 page

**Priority** P0 · **Where** Cloudflare Workers & Pages

Unknown URLs on the live site return the homepage with status 200. The build now includes `404.html`, which Cloudflare Pages uses automatically.

- [ ] Test the local build in a browser, then deploy it. The working tree also holds the unreleased delivery and Mumbai to Pune features.
- [ ] Check that the project is a **Pages** project. If it is a **Worker** with static assets, set `not_found_handling` to `"404-page"` in its assets settings.
- [ ] Remove any catch-all rule that sends `/*` to `/index.html`.

**Done when**

- `curl -sI https://desiroads.space/nope` starts with `HTTP/2 404`.
- `curl -sI https://desiroads.space/mumbai-pune-truck-route/` starts with `HTTP/2 200`.
- The `/assets/index-*.js` file is served with `max-age=31536000, immutable`.
