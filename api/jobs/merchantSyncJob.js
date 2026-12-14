// Command line and scheduled entry point. Run from api/:
//   node jobs/merchantSyncJob.js --check            test the connection
//   node jobs/merchantSyncJob.js --dry-run          validate products, send nothing
//   node jobs/merchantSyncJob.js --product <id>     send one product
//   node jobs/merchantSyncJob.js --status <id>      Google approval status of one product
//   node jobs/merchantSyncJob.js --limit 10         send up to 10 new or changed products
//   node jobs/merchantSyncJob.js --all              send everything new, changed or due for refresh
import 'dotenv/config';
import dns from 'node:dns';
import { parseArgs } from 'node:util';
import mongoose from 'mongoose';
import { verifyConnection } from '../services/googleMerchantService.js';
import { refreshGoogleStatus, syncMany, syncProduct } from '../services/merchantSyncService.js';

const run = async () => {
  const { values } = parseArgs({
    options: {
      check: { type: 'boolean' },
      'dry-run': { type: 'boolean' },
      product: { type: 'string' },
      status: { type: 'string' },
      limit: { type: 'string' },
      all: { type: 'boolean' },
      force: { type: 'boolean' },
    },
  });

  if (values.check) {
    const report = await verifyConnection();
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exitCode = 1;
    return;
  }

  const limit = values.limit ? Number(values.limit) : Infinity;
  if (values.limit && !(Number.isInteger(limit) && limit > 0)) throw new Error('--limit must be a positive number');
  if (!values.product && !values.status && !values['dry-run'] && !values.all && !values.limit) {
    throw new Error('Choose --check, --dry-run, --product <id>, --status <id>, --limit <n> or --all');
  }

  dns.setServers((process.env.DNS_SERVERS || '8.8.8.8,1.1.1.1').split(','));
  await mongoose.connect(process.env.MONGO);
  try {
    if (values.product) {
      console.log(await syncProduct(values.product, { force: values.force }));
    } else if (values.status) {
      console.log(JSON.stringify(await refreshGoogleStatus(values.status), null, 2));
    } else {
      const summary = await syncMany({ limit, force: values.force, dryRun: values['dry-run'] });
      const { results, ...totals } = summary;
      console.log(JSON.stringify(totals, null, 2));

      const problems = new Map();
      for (const item of results) {
        for (const message of item.errors || (item.error ? [item.error] : [])) {
          problems.set(message, [...(problems.get(message) || []), item.productId]);
        }
      }
      for (const [message, ids] of problems) console.log(`${ids.length} x ${message} (e.g. ${ids[0]})`);
      if (summary.failed) process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error) => {
  console.error(`Merchant sync failed: ${error.message}`);
  process.exitCode = 1;
});
