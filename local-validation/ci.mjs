import{freeze,run}from'./run.mjs';const root=await freeze();await run(root,'development');await run(root,'test');
