// One row: the number of VMs matching the filter, from Prism Central's totalAvailableResults.
// Counting this way needs one small request per hypervisor, however many VMs there are. The VMs
// stream reads a page of 100 for every 100 VMs, which a busy relay can't always finish within the
// platform's 12-second paging budget; a count from it is then silently short.
//
// AHV and ESXi VMs are separate lists. The AHV request returns no row; it passes its total on in
// the URL fragment of the ESXi request (nextUrl paging), whose page returns the sum.
const AHV_PATH = '/vmm/v4.0/ahv/config/vms';
const ESXI_PATH = '/vmm/v4.0/esxi/config/vms';
const config = context.config || {};
const labels = { ON: 'On', OFF: 'Off' };
const metadata = (data && data.metadata) || {};
// The request asks for one row, so the rows can't stand in for a missing total: an empty page means
// none, and anything else leaves the count unknown (null) rather than short.
const rows = (data && data.data) || [];
const total = typeof metadata.totalAvailableResults === 'number' ? metadata.totalAvailableResults : rows.length === 0 ? 0 : null;

if (url.pathname.endsWith(AHV_PATH)) {
    const next = new URL(url.toString());
    next.pathname = next.pathname.slice(0, -AHV_PATH.length) + ESXI_PATH;
    const filter = next.searchParams.get('$filter');
    if (filter) {
        next.searchParams.set('$filter', filter.split('Vmm.Ahv.Config.PowerState').join('Vmm.Esxi.Config.PowerState'));
    }
    next.hash = 'ahvTotal=' + (total === null ? 'unknown' : total);
    result = [];
    pagingContext = next.toString();
} else {
    const ahvTotal = (/ahvTotal=(\w+)/.exec(url.hash) || [])[1];
    const known = ahvTotal !== undefined && ahvTotal !== 'unknown' && total !== null;
    result = [{ powerState: labels[config.powerState] || 'All', vms: known ? Number(ahvTotal) + total : null }];
    pagingContext = undefined;
}
