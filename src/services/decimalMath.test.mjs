import test from 'node:test';import assert from 'node:assert/strict';
import {decimal,multiplyDecimals,sumMoney} from './decimalMath.js';
test('12자리 환산 수량과 정확한 구매 금액 문자열',()=>{
 assert.equal(decimal('0.000000000001'),'0.000000000001');
 assert.equal(multiplyDecimals('0.1','0.2'), '0.02');
 assert.equal(multiplyDecimals('2','500'),'1000');
 assert.equal(multiplyDecimals('3','10.125',2),'30.38');
 assert.equal(sumMoney(['0.10','0.20','6000']), '6000.30');
 for(const x of ['0','-1','NaN','Infinity','1e3','0.0000000000001'])assert.throws(()=>decimal(x));
});
