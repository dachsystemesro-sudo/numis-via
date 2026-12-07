const {Worker}=require('node:worker_threads');
// A separate timer thread can terminate this geometry process even while its
// main JS thread is busy, or after the supervising recognition process exits.
const deadline=Number(process.argv[2]);
const remaining=Number.isFinite(deadline)?Math.max(1,Math.min(5000,deadline-Date.now())):5000;
const watchdog=new Worker("const {workerData}=require('node:worker_threads');setTimeout(()=>process.kill(process.pid),workerData);",{eval:true,execArgv:[],workerData:remaining});
module.exports=()=>watchdog.terminate();
