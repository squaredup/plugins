// When cost is grouped by a tag, each usage row carries a "tags" array of
// { namespace, key, value } objects. The platform drops arrays of objects before
// column expressions run, so read the tag value here, while the raw row is still
// whole. Grouping takes a single tag, so the first entry is the one asked for.
// Rows with no value for the tag are left empty. The script replaces pathToData, so
// it reads the items from each page's body itself.

result = (Array.isArray(data?.items) ? data.items : []).map(({ tags, ...row }) => ({
    ...row,
    tagValue: [].concat(tags ?? []).find((t) => t && typeof t === "object")?.value ?? null
}));
