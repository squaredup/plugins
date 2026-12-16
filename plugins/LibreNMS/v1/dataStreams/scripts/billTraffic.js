const g = (data && data.graph_data) || {};
const ticks = g.ticks || [];
const inData = g.in_data || [];
const outData = g.out_data || [];
const totData = g.tot_data || [];
const num = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));
const p95 = num(g.rate_95th);
const avg = num(g.rate_average);

result = ticks.map((t, i) => ({
    time: new Date(Number(t) * 1000).toISOString(),
    in: num(inData[i]),
    out: num(outData[i]),
    total: num(totData[i]),
    rate95th: p95,
    rateAverage: avg
}));
