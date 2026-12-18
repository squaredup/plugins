result = (data?.entries || []).map((tenant) => ({
    ...tenant,
    networks: (tenant.networks || []).join(', ')
}));
