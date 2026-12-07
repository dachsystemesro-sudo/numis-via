// Application-local transport guard, not a firewall or an OS policy change.
// No fallback download is permitted in either OCR worker or its parent.
let attempts=0;
const denied=()=>{attempts++;throw Error('offline_network_forbidden');};
globalThis.fetch=denied;globalThis.WebSocket=class{constructor(){denied();}};
for(const [name,methods] of [['node:http',['request','get']],['node:https',['request','get']],['node:net',['connect','createConnection']],['node:tls',['connect']],['node:dgram',['createSocket']]]){const module=require(name);for(const method of methods)module[method]=denied;}
const socket=require('node:net').Socket;socket.prototype.connect=denied;
module.exports={attempts:()=>attempts};
