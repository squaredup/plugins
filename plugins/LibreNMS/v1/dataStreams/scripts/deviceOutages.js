// An outage still in progress has up_again null. In column expressions a null cell doesn't read as
// falsy, so the ongoing case is worked out here. Times are Unix seconds (UTC).
const nowSeconds = Math.floor(Date.now() / 1000);
const toNumber = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));
const toIso = (s) => (s ? new Date(s * 1000).toISOString() : null);

result = ((data && data.outages) || []).map((o) => {
    const down = toNumber(o.going_down);
    const up = toNumber(o.up_again);
    return {
        wentDown: toIso(down),
        cameBackUp: toIso(up),
        outageDuration: down ? Math.max(0, (up || nowSeconds) - down) : null,
        ongoing: !up
    };
});
