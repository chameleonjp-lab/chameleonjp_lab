import { publishStatistics } from './publish-statistics.mjs';
import { resolve } from 'node:path';
await publishStatistics(resolve(process.argv[2] || 'dist'));
