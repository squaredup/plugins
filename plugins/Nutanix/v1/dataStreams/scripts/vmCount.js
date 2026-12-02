// One row: the number of VMs matching the filter, from Prism Central's totalAvailableResults.
// Counting this way needs one small request, however many VMs there are. The VMs stream reads
// a page of 100 for every 100 VMs, which a busy relay can't always finish within the platform's
// 12-second paging budget; a count from it is then silently short.
const config = context.config || {};
const labels = { ON: 'On', OFF: 'Off' };
const metadata = (data && data.metadata) || {};
const total = typeof metadata.totalAvailableResults === 'number' ? metadata.totalAvailableResults : ((data && data.data) || []).length;

result = [{ powerState: labels[config.powerState] || 'All', vms: total }];
