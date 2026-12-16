// Counts objects of one or more types, grouped by the fields chosen in the tile. The query fetches every object in one
// unpaged request but selects only the grouped fields, and this script returns one row per distinct combination, so a large
// estate (tens of thousands of devices) stays inside the tile's paging time budget and the response size limit.
if (data && Array.isArray(data.errors) && data.errors.length) {
    throw new Error(data.errors.map((e) => e.message).join("; "));
}

const config = (context && context.config) || {};
const dims = [].concat(config.groupBy || [])
    .map((v) => (v && typeof v === "object" ? v.value : v))
    .filter(Boolean);

const NOT_SET = "Not set";
const name = (o) => (o && typeof o.name === "string" && o.name) || NOT_SET;
const isSet = (v) => v !== null && v !== undefined && v !== "";
const titleCase = (s) => (typeof s === "string" && s ? s.charAt(0) + s.slice(1).toLowerCase() : NOT_SET);
const DAY = 86400000;
const now = Date.now();

const updatedAge = (value) => {
    const time = typeof value === "string" ? Date.parse(value) : NaN;
    if (isNaN(time)) {
        return NOT_SET;
    }
    const days = (now - time) / DAY;
    if (days < 30) {
        return "Under 30 days";
    }
    if (days < 90) {
        return "30 to 90 days";
    }
    if (days < 365) {
        return "90 days to a year";
    }
    return "Over a year";
};

const softwareSupport = (sv) => {
    if (!sv) {
        return "No software version";
    }
    // Date-only value: compare at 12:00 UTC so the day doesn't shift for viewers west of UTC
    const time = typeof sv.end_of_support_date === "string" ? Date.parse(sv.end_of_support_date + "T12:00:00Z") : NaN;
    if (isNaN(time)) {
        return "No end-of-support date";
    }
    return time < now ? "Past end of support" : "Supported";
};

// Each dimension adds one or more columns to the row. VALID mirrors the query expression in objectBreakdown.json: a
// dimension only groups the types that have the field, so a type without it isn't given a misleading "Not set".
const ALL = ["devices", "virtual_machines", "locations", "racks", "prefixes", "ip_addresses", "vlans", "circuits"];
const VALID = {
    role: ["devices", "virtual_machines", "racks", "prefixes", "ip_addresses", "vlans"],
    location: ["devices", "racks"],
    locationType: ["locations"],
    platform: ["devices", "virtual_machines"],
    manufacturer: ["devices"],
    model: ["devices"],
    softwareVersion: ["devices", "virtual_machines"],
    softwareSupport: ["devices", "virtual_machines"],
    cluster: ["virtual_machines"],
    type: ["prefixes", "ip_addresses"],
    namespace: ["prefixes"],
    vlanGroup: ["vlans"],
    provider: ["circuits"],
    circuitType: ["circuits"],
    dataGaps: ["devices", "virtual_machines", "ip_addresses"],
};
const LABELS = {
    devices: "Devices",
    virtual_machines: "Virtual machines",
    locations: "Locations",
    racks: "Racks",
    prefixes: "Prefixes",
    ip_addresses: "IP addresses",
    vlans: "VLANs",
    circuits: "Circuits",
};

const extractors = {
    status: (i) => ({ status: name(i.status) }),
    role: (i) => ({ role: name(i.role) }),
    location: (i) => ({ location: name(i.location) }),
    locationType: (i) => ({ locationType: name(i.location_type) }),
    tenant: (i) => ({ tenant: name(i.tenant) }),
    platform: (i) => ({ platform: name(i.platform) }),
    manufacturer: (i) => ({ manufacturer: name(i.device_type && i.device_type.manufacturer) }),
    model: (i) => ({ model: (i.device_type && i.device_type.model) || NOT_SET }),
    softwareVersion: (i) => ({ softwareVersion: (i.software_version && i.software_version.version) || NOT_SET }),
    softwareSupport: (i) => ({ softwareSupport: softwareSupport(i.software_version) }),
    cluster: (i) => ({ cluster: name(i.cluster) }),
    type: (i) => ({ type: titleCase(i.type) }),
    namespace: (i) => ({ namespace: name(i.namespace) }),
    vlanGroup: (i) => ({ vlanGroup: name(i.vlan_group) }),
    provider: (i) => ({ provider: name(i.provider) }),
    circuitType: (i) => ({ circuitType: name(i.circuit_type) }),
    lastUpdated: (i) => ({ lastUpdated: updatedAge(i.last_updated) }),
    dataGaps: (i) => {
        // IP addresses: only whether the address is assigned to an interface
        if ("interfaces" in i) {
            return { unassigned: !((i.interfaces || []).length || (i.vm_interfaces || []).length) };
        }
        const out = {
            missingPrimaryIp: !(isSet(i.primary_ip4) || isSet(i.primary_ip6)),
            missingTenant: !isSet(i.tenant),
            missingPlatform: !isSet(i.platform),
        };
        // Serial and rack only exist on devices; virtual machines leave those columns out
        if ("serial" in i) {
            out.missingSerial = !isSet(i.serial);
        }
        if ("rack" in i) {
            out.missingRack = !isSet(i.rack);
        }
        out.incomplete = Object.keys(out).some((k) => out[k]);
        return out;
    },
};

const root = (data && data.data) || {};
const groups = new Map();
const types = Object.keys(root).filter((t) => ALL.includes(t));

types.forEach((t) => {
    const used = dims.filter((d) => extractors[d] && (VALID[d] || ALL).includes(t));
    const list = Array.isArray(root[t]) ? root[t] : [];
    list.forEach((item) => {
        const row = { objectType: LABELS[t] };
        used.forEach((d) => Object.assign(row, extractors[d](item)));
        const key = JSON.stringify(row);
        const existing = groups.get(key);
        if (existing) {
            existing.count += 1;
        } else {
            groups.set(key, Object.assign(row, { count: 1 }));
        }
    });
    // A type with no objects still gets a zero row, so its count tiles show 0 rather than no data
    if (!list.length) {
        groups.set(t, { objectType: LABELS[t], count: 0 });
    }
});

result = Array.from(groups.values());
