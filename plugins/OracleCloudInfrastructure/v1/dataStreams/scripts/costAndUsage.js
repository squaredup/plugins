// When cost is grouped by a tag, each usage row carries a "tags" array of
// { namespace, key, value } objects. The platform drops arrays of objects before
// column expressions run, so read the tag value here, while the raw row is still
// whole. Grouping takes a single tag, so the first entry is the one asked for.
// Rows with no value for the tag are left empty. The script replaces pathToData, so
// it reads the items from each page's body itself.
//
// Compartments are requested by path, because names repeat under different parents.
// OCI writes the path "<tenancy>/<parent>/<child>"; the name given here matches the
// name the compartment is imported with, so the column links to it: the tenancy name
// for the root compartment, otherwise the path below the root joined with " / ".
// Compartment names cannot contain "/". Quantity only means something per unit, so it
// is left empty on rows that were not grouped by unit (OCI does not allow grouping by
// unit alongside a tag).

const importedName = (path) => {
    const segments = String(path).split("/").filter(Boolean);
    return segments.length > 1 ? segments.slice(1).join(" / ") : segments[0] ?? null;
};

result = (Array.isArray(data?.items) ? data.items : []).map(({ tags, ...row }) => ({
    ...row,
    compartmentName: row.compartmentPath ? importedName(row.compartmentPath) : row.compartmentName ?? null,
    computedQuantity: row.unit ? row.computedQuantity : null,
    tagValue: [].concat(tags ?? []).find((t) => t && typeof t === "object")?.value ?? null
}));
