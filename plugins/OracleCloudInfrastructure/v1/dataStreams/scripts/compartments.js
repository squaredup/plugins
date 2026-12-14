// Compartment names only need to be unique under the same parent, so two teams can
// each have a "Production" compartment. Build each compartment's path from its parents
// ("TeamA / Production") so imported names stay distinct. Compartments directly under
// the root keep their plain name. The list is fetched 1000 at a time and runs once per
// page, so a parent on another page ends the path early; tenancies rarely hold more.

const items = Array.isArray(data) ? data : [];
const byId = Object.fromEntries(items.map((c) => [c.id, c]));

const pathOf = (compartment) => {
    const names = [];
    const seen = new Set();
    for (let c = compartment; c && !seen.has(c.id); c = byId[c.compartmentId]) {
        seen.add(c.id);
        names.unshift(c.name);
    }
    return names.join(" / ");
};

result = items.map((c) => ({ ...c, path: pathOf(c) }));
