const value = (v) => (v === undefined ? null : v);

// Prism Central keeps AHV and ESXi VMs in separate lists with different shapes. This stream reads
// every page of the AHV list, then every page of the ESXi list, by setting the next page's URL
// itself (nextUrl paging). The ESXi request keeps this request's filters. "AHV only" stops after the
// AHV list.
const PAGE_SIZE = 100;
const AHV_PATH = '/vmm/v4.0/ahv/config/vms';
const ESXI_PATH = '/vmm/v4.0/esxi/config/vms';
const isEsxi = url.pathname.endsWith(ESXI_PATH);
const ESXI_SELECT = 'extId,name,powerState,cluster/extId,host/extId,numCpus,numCoresPerSocket,memorySizeBytes,disks,nutanixGuestTools,guestOsName,categories,description';

const ipAddressesOf = (nics) => {
    const addresses = new Set();
    const add = (address) => {
        if (address && address.value) {
            addresses.add(address.value);
        }
    };
    for (const nic of nics || []) {
        // v4.1 and later name these nicNetworkInfo; Prism Central 7.5 returns both.
        const info = nic.networkInfo || nic.nicNetworkInfo || {};
        // AHV
        const ipv4Info = info.ipv4Info || {};
        (ipv4Info.learnedIpAddresses || []).forEach(add);
        add(info.ipv4Config && info.ipv4Config.ipAddress);
        // ESXi
        ((info.ipAddressInfo || {}).ipv4Addresses || []).forEach(add);
    }
    return [...addresses];
};

// Only disks backed by a vDisk carry a size; CD-ROMs and volume group attachments don't.
const diskCapacityOf = (disks) =>
    (disks || []).reduce((total, disk) => {
        const size = disk.backingInfo && disk.backingInfo.diskSizeBytes;
        return typeof size === 'number' ? total + size : total;
    }, 0);

// Nutanix Guest Tools: guestTools on AHV, nutanixGuestTools on ESXi. VMware Tools aren't reported.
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

const vms = (data && data.data) || [];

const toRow = (vm) => {
    const guestTools = (isEsxi ? vm.nutanixGuestTools : vm.guestTools) || {};
    const coresPerSocket = vm.numCoresPerSocket || 1;
    // ESXi gives the total vCPU count; AHV gives sockets.
    const vCpus = isEsxi ? value(vm.numCpus) : (vm.numSockets || 1) * coresPerSocket;
    // An ESXi socket count can't be worked out without cores per socket, and a partly used last socket
    // still counts.
    const numSockets = isEsxi
        ? typeof vm.numCpus === 'number' && vm.numCoresPerSocket
            ? Math.ceil(vm.numCpus / vm.numCoresPerSocket)
            : null
        : value(vm.numSockets);

    return {
        extId: vm.extId,
        name: vm.name,
        powerState: vm.powerState || null,
        hypervisorType: isEsxi ? 'ESX' : 'AHV',
        // clusterName and hostName come from the imported objects; emitting them here would replace
        // the lookup.
        clusterExtId: (vm.cluster && vm.cluster.extId) || null,
        hostExtId: (vm.host && vm.host.extId) || null,
        vCpus,
        numSockets,
        numCoresPerSocket: value(vm.numCoresPerSocket),
        memoryGiB: typeof vm.memorySizeBytes === 'number' ? vm.memorySizeBytes / 1073741824 : null,
        diskCapacityGiB: diskCapacityOf(vm.disks) / 1073741824,
        diskCount: (vm.disks || []).filter((disk) => disk.backingInfo && typeof disk.backingInfo.diskSizeBytes === 'number').length,
        // ESXi reports the guest OS from VMware Tools; AHV only through Nutanix Guest Tools.
        guestOs: (isEsxi && vm.guestOsName) || guestTools.guestOsVersion || null,
        guestTools: guestToolsStatusOf(isEsxi ? vm.nutanixGuestTools : vm.guestTools),
        ipAddresses: ipAddressesOf(vm.nics),
        // The rest exist on AHV only.
        machineType: vm.machineType || null,
        // UNPROTECTED, PD_PROTECTED (a protection domain) or RULE_PROTECTED (a protection policy).
        protectionType: vm.protectionType || null,
        categoryExtIds: categoryIdsOf(vm),
        isAgentVm: value(vm.isAgentVm),
        description: vm.description || null,
        createTime: vm.createTime || null
    };
};

result = vms.filter(inSelectedCategory).map(toRow);

// Next page of this list, else the first ESXi page, else done. With "even" or "odd" pages the stream
// reads every other page, so a SQL tile can read both halves at once and union them. Each list is read
// the same way: the odd half starts the ESXi list at page 1.
const pages = (context.config || {}).pages;
const step = pages === 'even' || pages === 'odd' ? 2 : 1;

// A SQL tile returns nothing at all, without an error, when one of its tables has no rows. A Prism Central
// with 100 or fewer items leaves the odd half empty, which would blank every tile that reads it, so an
// empty page of an even or odd read returns one row instead, with every column (the SQL engine takes a
// table's columns from its rows, and a union needs the same columns) and no ID. The dashboards' SQL drops it.
if (step === 2 && result.length === 0) {
    result = [Object.fromEntries(Object.keys(toRow({})).map((key) => [key, null]))];
}

const page = Number(url.searchParams.get('$page') || 0);
const total = data && data.metadata && data.metadata.totalAvailableResults;
const morePages = typeof total === 'number' ? (page + step) * PAGE_SIZE < total : vms.length === PAGE_SIZE;
if (morePages) {
    const next = new URL(url.toString());
    next.searchParams.set('$page', String(page + step));
    pagingContext = next.toString();
} else if (!isEsxi && url.pathname.endsWith(AHV_PATH) && (context.config || {}).hypervisor !== 'ahv') {
    const next = new URL(url.toString());
    next.pathname = next.pathname.slice(0, -AHV_PATH.length) + ESXI_PATH;
    next.searchParams.set('$page', pages === 'odd' ? '1' : '0');
    const withNics = (url.searchParams.get('$select') || '').split(',').includes('nics');
    next.searchParams.set('$select', ESXI_SELECT + (withNics ? ',nics' : ''));
    pagingContext = next.toString();
} else {
    pagingContext = undefined;
}
