# 02 Redirect www to the main domain

**Priority** P0 · **Where** Cloudflare > desiroads.space > Rules > Redirect Rules

`https://www.desiroads.space/` returns error 522. Its DNS record goes through Cloudflare, but the server behind it does not respond.

- [ ] In DNS, keep the `www` record **Proxied** (orange cloud).
- [ ] Create a redirect rule. When the hostname equals `www.desiroads.space`, use a dynamic redirect to `concat("https://desiroads.space", http.request.uri.path)`.
- [ ] Set the status to 301 and turn on **Preserve query string**.

**Done when** `curl -sI "https://www.desiroads.space/about/?a=1"` returns 301 with `location: https://desiroads.space/about/?a=1`.
