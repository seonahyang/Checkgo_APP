import test from 'node:test';import assert from 'node:assert/strict';
import {durableWrite} from './pendingWrites.js';
test('응답 유실 후 같은 requestId·본문으로 재시도하고 변경 입력은 차단한다',async()=>{
 const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 let prepared=0;const sent=[];
 const task={userId:'test',operation:'buy',intent:{quantity:'2',brand:'A'},prepare:async()=>{prepared++;return {occurredAt:'fixed',quantity:'2'};},send:async payload=>{sent.push(payload);if(sent.length===1)throw new Error('connection lost');return 1;}};
 await assert.rejects(durableWrite(task));
 await assert.rejects(durableWrite({...task,intent:{quantity:'3'}}));
 assert.equal(await durableWrite({...task,intent:{brand:'A',quantity:'2'}}),1);
 assert.equal(prepared,1);assert.deepEqual(sent[0],sent[1]);assert.equal(storage.size,0);
});
