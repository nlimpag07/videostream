# Scraper fixtures

Raw HTML/XML snapshots of the source site, used to build and test the scraper's
parsers without network access. Save the server's raw response (view-source or
`curl`), not a browser "Save Page As → Complete" copy.

| File | Page |
|------|------|
| `home.html` | Homepage — latest episodes are `<article>` tags inside `div.popularslider` |
| `feed.xml` | RSS feed (`/feed`) |
| `episode.html` | One episode page |
| `series.html` | The series page that episode belongs to |
