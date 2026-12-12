// One row: the number of alerts matching the filter, from Prism Central's totalAvailableResults.
// Counting this way needs one small request, however many alerts there are, where counting the
// rows of the alerts stream reads every page.
const config = context.config || {};
const labels = { CRITICAL: 'Critical', WARNING: 'Warning', INFO: 'Info' };
const metadata = (data && data.metadata) || {};
// With $limit=1 the rows can only show whether there are none, so without a total any other count is unknown.
const rows = (data && data.data) || [];
const total = typeof metadata.totalAvailableResults === 'number' ? metadata.totalAvailableResults : rows.length === 0 ? 0 : null;

result = [{ severity: labels[config.severity] || 'All', alerts: total }];
