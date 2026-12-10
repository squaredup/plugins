const ipv4 = (address) => (address && address.ipv4 && address.ipv4.value) || null;
const sizes = { STARTER: 'Starter', SMALL: 'Small', LARGE: 'Large', EXTRALARGE: 'Extra large' };

result = ((data && data.data) || []).map((pc) => {
    const config = pc.config || {};
    const resources = config.resourceConfig || {};
    const network = pc.network || {};

    return {
        extId: pc.extId,
        name: config.name || null,
        // Reported as pc.7.5.1.12; the prefix is dropped to match how the version is usually written.
        version: ((config.buildInfo && config.buildInfo.version) || '').replace(/^pc\./, '') || null,
        size: sizes[config.size] || config.size || null,
        nodeCount: Array.isArray(pc.nodeExtIds) ? pc.nodeExtIds.length : null,
        vCpus: typeof resources.numVcpus === 'number' ? resources.numVcpus : null,
        memoryGiB: typeof resources.memorySizeBytes === 'number' ? resources.memorySizeBytes / 1073741824 : null,
        externalAddress: ipv4(network.externalAddress),
        fqdn: network.fqdn || null,
        createdTime: pc.createdTime || null
    };
});
