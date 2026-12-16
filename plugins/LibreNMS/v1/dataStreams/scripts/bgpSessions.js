// list_bgp has no "not established" filter, so that choice is applied here. Empty strings from the
// API become null so blank cells are really empty. Timers are seconds, as the API returns them.
const text = (v) => (typeof v === 'string' && v.trim() && v.trim() !== '0.0.0.0' && v.trim() !== '0' ? v.trim() : null);
const toNumber = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));
const config = context.config || {};
const notEstablished = config.state === 'notEstablished';

result = ((data && data.bgp_sessions) || [])
    .filter((s) => !notEstablished || String(s.bgpPeerState).toLowerCase() !== 'established')
    .map((s) => ({
        peerId: String(s.bgpPeer_id),
        deviceId: String(s.device_id),
        peer: text(s.bgpPeerIdentifier),
        remoteAs: toNumber(s.bgpPeerRemoteAs),
        asName: text(s.astext),
        state: text(s.bgpPeerState),
        adminStatus: text(s.bgpPeerAdminStatus),
        localAddress: text(s.bgpLocalAddr),
        description: text(s.bgpPeerDescr),
        establishedFor: String(s.bgpPeerState).toLowerCase() === 'established' ? toNumber(s.bgpPeerFsmEstablishedTime) : null,
        lastError: text(s.bgpPeerLastErrorText),
        updatesIn: toNumber(s.bgpPeerInUpdates),
        updatesOut: toNumber(s.bgpPeerOutUpdates),
        vrf: text(s.context_name)
    }));
