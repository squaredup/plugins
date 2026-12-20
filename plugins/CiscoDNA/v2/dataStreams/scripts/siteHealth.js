// Catalyst Center adds a summary row ("All Buildings" or "All Areas") whose siteId is its name
// rather than a site UUID. Drop it: it isn't a site, and it would link to an object that doesn't
// exist. The filter is per row, so it is safe on every page.
result = (data?.response ?? []).filter((site) => site.siteId !== site.siteName && !String(site.siteId ?? "").trim().startsWith("All "));
