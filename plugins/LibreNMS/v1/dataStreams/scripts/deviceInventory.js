// Port rows are about half of a switch's inventory and duplicate the device's ports, so they are
// dropped unless asked for. The API has no class filter, so this has to happen here.
const config = context.config || {};
const includePorts = config.components === 'all';
const list = (data && data.inventory) || [];
result = includePorts ? list : list.filter((i) => i.entPhysicalClass !== 'port');
