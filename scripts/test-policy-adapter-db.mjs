// Real SQL integration for the SAME JS RPC adapter used by the UI. No production URL.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { createPolicyService } from '../src/services/policyService.js';
if (process.env.CHECKGO_TEST_DIR) assert.ok(process.env.CHECKGO_TEST_DIR.startsWith('/'));
const db=readFileSync(`${process.env.CHECKGO_TEST_DIR || '/tmp'}/checkgo-policy-last-db`,'utf8').trim();
assert.match(db,/^checkgo_policy_test_\d+$/);
const uid='00000000-0000-0000-0000-000000000002';
const quote=x=>`'${String(x).replaceAll("'","''")}'`;
function query(sql){return execFileSync('psql',['-X','-h',process.env.CHECKGO_TEST_DIR || '127.0.0.1','-p','55439','-d',db,'-v','ON_ERROR_STOP=1','-Atq','-c',`begin;set role authenticated;select set_config('request.jwt.claim.sub','${uid}',true);${sql};commit;`],{encoding:'utf8'}).trim().split('\n').at(-1);}
const api=createPolicyService({rpc:async(name,args)=>{
 assert.match(name,/^checkgo_[a-z_0-9]+$/);
 const params=Object.entries(args).map(([key,value])=>{
  assert.match(key,/^p_[a-z_]+$/);
  const literal=value==null?'NULL':Array.isArray(value)&&key.endsWith('ids')?`array[${value.map(Number).join(',')}]::bigint[]`:typeof value==='object'?`${quote(JSON.stringify(value))}::jsonb`:quote(value);
  return `${key}=>${literal}`;
 }).join(',');
 try {const expression=`public.${name}(${params})`;const sql=name==='checkgo_low_stock'?`select coalesce(jsonb_agg(r),'[]') from ${expression} r`:`select to_jsonb(${expression})`;return {data:JSON.parse(query(sql)||'null'),error:null};}
 catch(error){return {data:null,error:{message:error.stderr?.toString()||error.message}};}
}});
const category=Number(query("select id from public.categories where name='테스트 식품'"));
const place=Number(query("select id from public.places where name='본가'"));
const item=await api.resolveItem({name:'어댑터 통합 검증',categoryId:category,baseUnit:'g'});
await api.saveWishlist([{placeId:place,itemId:item.id,brand:'A'},{placeId:place,itemId:item.id,brand:'B'}]);
await api.recordPurchase({requestId:crypto.randomUUID(),placeId:place,occurredAt:new Date().toISOString(),totalAmount:'6000.00',items:[{itemId:item.id,unitVersion:1,brand:'A',purchaseUnit:'팩',conversionRatio:'500',quantity:'2',lineTotal:'6000.00'}]});
const analysis=await api.productAnalysis(item.id);
assert.equal(Number(analysis.stock),1000);assert.equal(Number(analysis.average_unit_cost),6);assert.equal(analysis.latest.brand,'A');
assert.equal(query(`select count(*) from public.wishlist_items where item_id=${item.id} and brand='A'`),'0');
assert.equal(query(`select count(*) from public.wishlist_items where item_id=${item.id} and brand='B'`),'1');
await api.changeBaseUnit({requestId:crypto.randomUUID(),itemId:item.id,expectedVersion:1,newUnit:'kg',ratio:'0.001'});
const inv=Number(query(`select id from public.inventories where item_id=${item.id}`));
await api.consume({requestId:crypto.randomUUID(),inventoryId:inv,quantity:'0.999',unitVersion:2,occurredAt:new Date().toISOString()});
assert.ok((await api.lowStock({placeId:place})).some(r=>r.inventory_id===inv));
await api.setLowStockExcluded([inv],true);
assert.ok(!(await api.lowStock({placeId:place})).some(r=>r.inventory_id===inv));
await api.setLowStockExcluded([inv],false);
assert.ok((await api.lowStock({placeId:place})).some(r=>r.inventory_id===inv));
console.log('UI policyService → real local PostgreSQL RPC integration passed.');
