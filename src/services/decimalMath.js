// Decimal strings are sent to PostgreSQL without JS floating-point conversion.
export function decimal(value, maxScale = 12, positive = true) {
  const s=String(value ?? '').trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error('올바른 숫자를 입력해주세요.');
  const [whole,fraction='']=s.split('.');
  if (fraction.length>maxScale || BigInt(whole)>=1000000000000000000n || (positive && BigInt(whole+fraction)===0n)) {
    throw new Error(`0보다 큰 수량·비율을 소수 ${maxScale}자리까지 입력해주세요.`);
  }
  return `${BigInt(whole)}${fraction ? `.${fraction}` : ''}`;
}
export function multiplyDecimals(a,b,scale=12) {
  const parts=v=>{const [w,f='']=decimal(v,12,false).split('.');return [BigInt(w+f),f.length];};
  const [x,xs]=parts(a),[y,ys]=parts(b);let n=x*y;const shift=xs+ys-scale;
  if(shift>0) {const divisor=10n**BigInt(shift);n=(n+divisor/2n)/divisor;} else n*=10n**BigInt(-shift);
  const text=n.toString().padStart(scale+1,'0');
  return scale ? `${text.slice(0,-scale)}.${text.slice(-scale)}`.replace(/\.?0+$/,'') || '0' : text;
}
export function sumMoney(values) {
  const total=values.reduce((sum,v)=>{const [w,f='']=decimal(v,2,false).split('.');return sum+BigInt(w)*100n+BigInt(f.padEnd(2,'0'));},0n);
  return `${total/100n}.${String(total%100n).padStart(2,'0')}`;
}
