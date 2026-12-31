// The request filters by repository only when a single one is selected, so narrow to the selected
// repositories here when more than one is chosen. repo_id and repo_name are renamed to the column
// names the dashboards use, and the bulky evidence field is dropped to keep the response small.
const selected = (context.config && context.config.repository) || [];
const ids = new Set(selected.map((o) => [].concat(o.rawId)[0]));

result = (data.items || [])
    .filter((f) => ids.size === 0 || ids.has(f.repo_id))
    .map(({ reachability_call_stack, repo_id, repo_name, ...f }) => ({
        ...f,
        repository_id: repo_id,
        repository_name: repo_name
    }));
