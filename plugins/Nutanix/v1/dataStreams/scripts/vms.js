const value = (v) => (v === undefined ? null : v);

const ipAddressesOf = (nics) => {
    const addresses = new Set();
    for (const nic of nics || []) {
        // v4.1 and later name these nicNetworkInfo; Prism Central 7.5 returns both.
        const info = nic.networkInfo || nic.nicNetworkInfo || {};
        const ipv4Info = info.ipv4Info || {};
        for (const learned of ipv4Info.learnedIpAddresses || []) {
            if (learned && learned.value) {
                addresses.add(learned.value);
            }
        }
        const configured = info.ipv4Config && info.ipv4Config.ipAddress;
        if (configured && configured.value) {
            addresses.add(configured.value);
        }
    }
    return [...addresses];
};

// Only disks backed by a vDisk carry a size; CD-ROMs and volume group attachments don't.
const diskCapacityOf = (disks) =>
    (disks || []).reduce((total, disk) => {
        const size = disk.backingInfo && disk.backingInfo.diskSizeBytes;
        return typeof size === 'number' ? total + size : total;
    }, 0);

const guestToolsStatusOf = (guestTools) => {
    if (!guestTools || !guestTools.isInstalled) {
        return 'Not installed';
    }
    return guestTools.isReachable ? 'Installed' : 'Not reachable';
};

// Prism Central returns HTTP 500 for a category $filter, so the category selection is applied here.
// A VM matches when it carries any selected category.
const selectedCategories = new Set(((context.config || {}).category || []).map((o) => [].concat(o.rawId)[0]).filter(Boolean));
const categoryIdsOf = (vm) => (vm.categories || []).map((c) => c && c.extId).filter(Boolean);
const inSelectedCategory = (vm) => selectedCategories.size === 0 || categoryIdsOf(vm).some((id) => selectedCategories.has(id));

result = ((data && data.data) || []).filter(inSelectedCategory).map((vm) => {
    const guestTools = vm.guestTools || {};
    const sockets = vm.numSockets || 1;
    const coresPerSocket = vm.numCoresPerSocket || 1;

    return {
        extId: vm.extId,
        name: vm.name,
        powerState: vm.powerState || null,
        // clusterName and hostName come from the imported objects; emitting them here would replace
        // the lookup.
        clusterExtId: (vm.cluster && vm.cluster.extId) || null,
        hostExtId: (vm.host && vm.host.extId) || null,
        vCpus: sockets * coresPerSocket,
        numSockets: value(vm.numSockets),
        numCoresPerSocket: value(vm.numCoresPerSocket),
        memoryGiB: typeof vm.memorySizeBytes === 'number' ? vm.memorySizeBytes / 1073741824 : null,
        diskCapacityGiB: diskCapacityOf(vm.disks) / 1073741824,
        diskCount: (vm.disks || []).filter((disk) => disk.backingInfo && typeof disk.backingInfo.diskSizeBytes === 'number').length,
        guestOs: guestTools.guestOsVersion || null,
        guestTools: guestToolsStatusOf(vm.guestTools),
        ipAddresses: ipAddressesOf(vm.nics),
        machineType: vm.machineType || null,
        // UNPROTECTED, PD_PROTECTED (a protection domain) or RULE_PROTECTED (a protection policy).
        protectionType: vm.protectionType || null,
        categoryExtIds: categoryIdsOf(vm),
        isAgentVm: value(vm.isAgentVm),
        description: vm.description || null,
        createTime: vm.createTime || null
    };
});
