// The detail response includes the WPA passphrase (securityConfiguration.passphrase) and other
// secrets, so the row is built from an explicit allow-list. Never spread the response.
const r = data || {};
const sec = r.securityConfiguration || {};
const bool = (v) => (typeof v === 'boolean' ? v : null);
const freqs = Array.isArray(r.broadcastingFrequenciesGHz)
    ? r.broadcastingFrequenciesGHz.filter((f) => typeof f === 'number')
    : null;

result = [{
    id: r.id ?? null,
    name: r.name ?? null,
    enabled: bool(r.enabled),
    type: r.type ?? null,
    securityType: sec.type ?? null,
    fastRoamingEnabled: bool(sec.fastRoamingEnabled),
    hideName: bool(r.hideName),
    broadcastingFrequenciesGHz: freqs,
    bandSteeringEnabled: bool(r.bandSteeringEnabled),
    clientIsolationEnabled: bool(r.clientIsolationEnabled),
    multicastToUnicastConversionEnabled: bool(r.multicastToUnicastConversionEnabled),
    bssTransitionEnabled: bool(r.bssTransitionEnabled),
    uapsdEnabled: bool(r.uapsdEnabled),
    arpProxyEnabled: bool(r.arpProxyEnabled),
    // networkName is a lookup on the imported Network, so only the id is emitted
    ...(r.network && r.network.networkId ? { networkId: r.network.networkId } : {})
}];
