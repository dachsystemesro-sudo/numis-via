const cpu=process.cpuUsage(),start=performance.now();
await import('../neutral-reader/job.mjs');
process.stderr.write('\nLOCAL_BASELINE_METRICS '+JSON.stringify({elapsed_ms:performance.now()-start,cpu:process.cpuUsage(cpu),max_rss_kib:process.resourceUsage().maxRSS})+'\n');
