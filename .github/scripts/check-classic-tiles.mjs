// Fails when a pull request adds or changes a dashboard tile that uses a classic visualisation which SmartViz can
// draw. Tiles the pull request leaves untouched are not reported, so older dashboards don't block unrelated changes.
// Usage: node .github/scripts/check-classic-tiles.mjs [base ref, default origin/main]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const baseRef = process.argv[2] ?? 'origin/main';

/** The classic data stream visualisations that have a SmartViz chart type. */
const CLASSIC_TYPES = {
    'data-stream-table': 'richTable',
    'data-stream-blocks': 'statusGrid',
    'data-stream-line-graph': 'line',
    'data-stream-bar-chart': 'bar',
    'data-stream-scalar': 'scalar',
    'data-stream-gauge': 'gauge',
    'data-stream-donut-chart': 'pie'
};

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });

// Compare against where the branch left the base, so tiles the base changed since then aren't counted as this PR's.
const baseCommit = git('merge-base', baseRef, 'HEAD').trim();

const readTilesAtBase = (file) => {
    try {
        return new Map(JSON.parse(git('show', `${baseCommit}:${file}`)).dashboard?.contents?.map((tile) => [tile.i, tile]) ?? []);
    } catch {
        return new Map();
    }
};

const changes = git('diff', '--name-status', '--find-renames', '--diff-filter=AMR', '-z', baseCommit, '--', 'plugins')
    .split('\0');
const changedFiles = [];

// A rename status is followed by the old and new paths; other statuses have one path.
for (let i = 0; i < changes.length - 1;) {
    const status = changes[i++];
    const oldFile = status.startsWith('R') ? changes[i++] : undefined;
    const file = changes[i++];
    if (file.endsWith('.dash.json') && fs.existsSync(file)) {
        changedFiles.push({ file, baseFile: oldFile ?? file });
    }
}

const findings = [];

for (const { file, baseFile } of changedFiles) {
    let contents;

    try {
        contents = JSON.parse(fs.readFileSync(file, 'utf8')).dashboard?.contents ?? [];
    } catch (error) {
        console.log(`[SKIP] ${file} is not valid JSON (${error.message}); validation reports it`);
        continue;
    }

    const tilesAtBase = readTilesAtBase(baseFile);

    for (const tile of contents) {
        const type = tile.config?.visualisation?.type;

        if (!CLASSIC_TYPES[type] || tile.config.vizSpec) {
            continue;
        }

        const tileAtBase = tilesAtBase.get(tile.i);

        if (tileAtBase && isDeepStrictEqual(tileAtBase.config, tile.config)) {
            continue;
        }

        findings.push(`${file}: "${tile.config.title ?? tile.i}" uses the classic ${type}; use a SmartViz ${CLASSIC_TYPES[type]} vizSpec`);
    }
}

if (findings.length > 0) {
    console.log(`[FAIL] ${findings.length} tile(s) added or changed with a classic visualisation:`);
    findings.forEach((finding) => console.log(`  - ${finding}`));
    console.log('Data stream tiles use a SmartViz vizSpec - see REVIEW.md and .claude/skills/build-plugin/references/oob-content.md.');
    process.exit(1);
}

console.log(`[PASS] No classic visualisations added or changed in ${changedFiles.length} dashboard(s)`);
