# 03 Set up Google Search Console

**Priority** P0 · **Where** [Search Console](https://search.google.com/search-console) and Cloudflare DNS

You can verify the site now. Do the sitemap and indexing steps after tickets 01 and 02.

## Verify the site

- [ ] Add a property and choose **Domain**, not URL prefix. Enter `desiroads.space`.
- [ ] Copy the `google-site-verification=...` TXT record.
- [ ] In Cloudflare DNS, add a TXT record with name `@` and that value. Keep it permanently.
- [ ] Return to Search Console and choose **Verify**. If it fails, wait and try again, as DNS changes can take time.

## Submit the pages

- [ ] Under **Sitemaps**, submit `https://desiroads.space/sitemap.xml`. Check for status **Success** and 5 discovered pages.
- [ ] Use **URL Inspection** on each page below. Choose **Test live URL**, then **Request indexing**.
  - [ ] `https://desiroads.space/`
  - [ ] `https://desiroads.space/how-to-play/`
  - [ ] `https://desiroads.space/mumbai-pune-truck-route/`
- [ ] For the homepage, open **View tested page** and check that the screenshot and HTML show the game's text.
- [ ] Inspect `https://desiroads.space/nope`. The live test should report a 404.

## Check after one week

- [ ] **Pages** report: the homepage is indexed. Read the reason given for each page that is not.
- [ ] Homepage inspection: the Google-selected canonical is `https://desiroads.space/`.
- [ ] **Manual actions** and **Security issues**: both are clear.
- [ ] Ignore "Page with redirect", "Alternate page with proper canonical tag" and 404 entries for URLs that should not exist.

## Check after 28 days

- [ ] **Performance** report: turn on clicks, impressions, click-through rate and position, then export queries, pages, countries and devices.
- [ ] Separate searches containing "desi roads" from the rest.
- [ ] Look for these searches: `indian truck simulator online`, `indian truck game online`, `truck wala game`, `ट्रक वाला गेम`.
- [ ] Add the results to SEO ticket 02 in `tickets.md`. Consider a Hindi page if Hindi or Hinglish searches appear.
- [ ] Check **Core Web Vitals** for mobile. It may be empty until the site has enough visitors.

**Done when** the sitemap status is Success, the homepage is indexed and the first 28-day export is saved.
