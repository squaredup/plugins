// One row: the number of alerts matching the filter, from Prism Central's totalAvailableResults.
// Counting this way needs one small request, however many alerts there are, where counting the
// rows of the alerts stream reads every page.
const config = context.config || {};
const labels = { CRITICAL: 'Critical', WARNING: 'Warning', INFO: 'Info' };
const metadata = (data && data.metadata) || {};
const total = typeof metadata.totalAvailableResults === 'number' ? metadata.totalAvailableResults : ((data && data.data) || []).length;

result = [{ severity: labels[config.severity] || 'All', alerts: total }];
