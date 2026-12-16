// list_ospf has no "not full" filter, so that choice is applied here. Empty strings from the API
// become null so blank cells are really empty.
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const toNumber = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));
const config = context.config || {};
const notFull = config.state === 'notFull';

result = ((data && data.ospf_neighbours) || [])
    .filter((n) => !notFull || String(n.ospfNbrState).toLowerCase() !== 'full')
    .map((n) => ({
        neighbourId: String(n.id),
        deviceId: String(n.device_id),
        neighbour: text(n.ospfNbrIpAddr),
        routerId: text(n.ospfNbrRtrId),
        state: text(n.ospfNbrState),
        priority: toNumber(n.ospfNbrPriority),
        events: toNumber(n.ospfNbrEvents),
        retransmitQueue: toNumber(n.ospfNbrLsRetransQLen),
        context: text(n.context_name)
    }));
