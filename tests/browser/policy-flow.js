async (page) => {
  // Deterministic UI transport fixture. Production Supabase is never contacted.
  const uid='00000000-0000-0000-0000-000000000001';
  const user={id:uid,aud:'authenticated',role:'authenticated',email:'local@example.invalid',user_metadata:{full_name:'로컬 테스트'},app_metadata:{provider:'email'}};
  const state={calls:[],errors:[],places:[{id:11,user_id:uid,name:'본가',place_type:'home',hidden_at:null,icon_key:'Home',color:'bg-blue-500'},{id:12,user_id:uid,name:'기숙사',place_type:'dorm',hidden_at:null,icon_key:'School',color:'bg-green-500'}],items:[{id:101,user_id:uid,product_id:1,name:'우유',category_id:1,base_unit:'kg',unit_version:1,low_stock_threshold:1,categories:{name:'식품'}}],stock:[{id:201,user_id:uid,place_id:11,product_id:1,item_id:101,current_quantity:.5,average_unit_cost:4000,low_stock_excluded:false,retired_at:null,updated_at:'2026-12-10T10:00:00Z'}],wishlist:[{id:301,user_id:uid,place_id:11,item_id:101,brand:'A',brand_source:'explicit',name:'우유',price:4000,shop:'동네 매장',status:'active',duplicate_of:null},{id:302,user_id:uid,place_id:11,item_id:101,brand:'B',brand_source:'explicit',name:'우유',price:null,shop:null,status:'active',duplicate_of:null}],orders:[{id:401,user_id:uid,place_id:11,purchased_at:'2026-12-10T10:00:00Z',total_amount:2000,stores:{name:'동네 매장'}}],purchases:[{id:501,user_id:uid,purchase_order_id:401,product_id:1,item_id:101,quantity:.5,purchase_unit:'kg',normalized_quantity:.5,line_total:2000,unit_price:4000,brand:'A',brand_source:'purchase'}],movements:[],profile:{custom_avatar_path:null,avatar_url:null},next:1000};
  const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
  const enrichStock=r=>({...r,user_items:state.items.find(i=>i.id===r.item_id),places:state.places.find(p=>p.id===r.place_id)});
  const enrichPurchase=r=>({...r,products:{name:'우유'},purchase_orders:state.orders.find(o=>o.id===r.purchase_order_id)});
  let loginSession;
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.hostname.endsWith('supabase.co')) throw new Error('Production request blocked');
    if(url.host!=='127.0.0.1:54321')return route.continue();
    const json=request.headers()['content-type']?.includes('application/json')&&request.postData()?JSON.parse(request.postData()):{};
    const reply=data=>route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
    if(url.pathname==='/auth/v1/logout') return reply({});
    if(url.pathname==='/auth/v1/token') return reply(loginSession);
    if(url.pathname.startsWith('/auth/v1/user')) {if(request.method()==='PUT')Object.assign(user.user_metadata,json.data);return reply(user);}
    if(url.pathname.startsWith('/storage/v1/object/sign/')) {
      if(request.method()==='POST')return reply({signedURL:'/object/sign/profile-images/test.png?token=test'});
      return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')});
    }
    if(url.pathname.startsWith('/storage/v1/object/'))return reply({Key:url.pathname.split('/object/')[1]});
    if(url.pathname.includes('/rpc/')){
      const name=url.pathname.split('/').at(-1);state.calls.push({name,args:json});
      const item=state.items.find(i=>i.id===Number(json.p_item_id));
      if(name==='checkgo_low_stock') return reply(state.stock.filter(r=>!r.retired_at&&(!json.p_place_id||r.place_id===Number(json.p_place_id))&&!state.places.find(p=>p.id===r.place_id)?.hidden_at&&(json.p_show_excluded||!r.low_stock_excluded)&&r.current_quantity<=state.items.find(i=>i.id===r.item_id).low_stock_threshold).map(r=>{const i=state.items.find(i=>i.id===r.item_id);return {inventory_id:r.id,item_id:i.id,place_id:r.place_id,place_name:state.places.find(p=>p.id===r.place_id).name,name:i.name,base_unit:i.base_unit,current_quantity:r.current_quantity,threshold:i.low_stock_threshold,excluded:r.low_stock_excluded};}));
      if(name==='checkgo_resolve_item') {
        let i=state.items.find(i=>i.name===json.p_name);if(!i){i={id:++state.next,user_id:uid,product_id:state.next,name:json.p_name,category_id:json.p_category_id,base_unit:json.p_base_unit,unit_version:1,low_stock_threshold:1,categories:{name:'식품'}};state.items.push(i);}return reply(i);
      }
      if(name==='checkgo_record_purchase_v2'){
        const order={id:++state.next,user_id:uid,place_id:Number(json.p_place_id),purchased_at:json.p_purchased_at,total_amount:Number(json.p_total_amount),stores:{name:'동네 매장'}};state.orders.push(order);
        for(const l of json.p_items){const i=state.items.find(i=>i.id===l.item_id);let inv=state.stock.find(s=>s.item_id===i.id&&s.place_id===order.place_id);if(!inv){inv={id:++state.next,user_id:uid,place_id:order.place_id,product_id:i.product_id,item_id:i.id,current_quantity:0,average_unit_cost:0,low_stock_excluded:false,retired_at:null,updated_at:order.purchased_at};state.stock.push(inv);}const q=Number(l.quantity)*Number(l.conversion_ratio);inv.average_unit_cost=(inv.current_quantity*inv.average_unit_cost+Number(l.line_total))/(inv.current_quantity+q);inv.current_quantity+=q;if(inv.current_quantity>i.low_stock_threshold)inv.low_stock_excluded=false;
          state.purchases.push({id:++state.next,user_id:uid,purchase_order_id:order.id,product_id:i.product_id,item_id:i.id,quantity:Number(l.quantity),purchase_unit:l.purchase_unit,normalized_quantity:q,line_total:Number(l.line_total),unit_price:Number(l.line_total)/Number(l.quantity),brand:l.brand,brand_source:'purchase'});
          if(inv.current_quantity>=1)state.wishlist=state.wishlist.filter(w=>!(w.place_id===order.place_id&&w.item_id===i.id&&(w.brand||'')===(l.brand||'')));
        }return reply(order.id);
      }
      if(name==='checkgo_consume_inventory_v2'){const r=state.stock.find(s=>s.id===json.p_inventory_id);const i=state.items.find(i=>i.id===r.item_id);r.current_quantity-=Number(json.p_quantity);state.movements.push({id:++state.next,user_id:uid,inventory_id:r.id,item_id:i.id,place_id:r.place_id,product_id:r.product_id,quantity:Number(json.p_quantity),unit_snapshot:i.base_unit,unit_cost:r.average_unit_cost,amount:Math.round(Number(json.p_quantity)*r.average_unit_cost*100)/100,moved_at:json.p_moved_at,movement_type:'OUT',products:{name:i.name,categories:{name:'식품'}}});return reply(state.next);}
      if(name==='checkgo_set_low_stock_excluded'){state.stock.filter(s=>json.p_inventory_ids.includes(s.id)).forEach(s=>s.low_stock_excluded=json.p_excluded);return reply(null);}
      if(name==='checkgo_change_base_unit'){const r=Number(json.p_ratio);state.stock.filter(s=>s.item_id===item.id).forEach(s=>{s.current_quantity*=r;s.average_unit_cost/=r;});state.purchases.filter(s=>s.item_id===item.id).forEach(s=>s.normalized_quantity*=r);item.base_unit=json.p_new_unit;item.unit_version++;item.low_stock_threshold*=r;return reply(++state.next);}
      if(name==='checkgo_product_analysis'){const bought=state.purchases.filter(p=>p.item_id===item.id);const latest=enrichPurchase(bought.at(-1));const stocks=state.stock.filter(s=>s.item_id===item.id);return reply({item,stock:stocks.reduce((s,r)=>s+r.current_quantity,0),average_unit_cost:stocks[0]?.average_unit_cost,average_purchase_price:bought.reduce((s,r)=>s+r.line_total,0)/bought.reduce((s,r)=>s+r.normalized_quantity,0),latest:{...latest,purchased_at:latest.purchase_orders.purchased_at,store_name:'동네 매장'},cheapest:{...latest,purchased_at:latest.purchase_orders.purchased_at,store_name:'동네 매장'},purchase_count:bought.length,usage_count:state.movements.length});}
      if(name==='checkgo_save_wishlist'){const ids=[];for(const e of json.p_entries){let w=state.wishlist.find(w=>w.place_id===Number(e.place_id)&&w.item_id===e.item_id&&(w.brand||'')===(e.brand||''));if(!w){w={id:++state.next,user_id:uid,place_id:Number(e.place_id),item_id:e.item_id,name:e.name||state.items.find(i=>i.id===e.item_id).name,brand:e.brand,brand_source:'explicit',price:e.price,shop:e.shop,status:'active',duplicate_of:null};state.wishlist.push(w);}ids.push(w.id);}return reply(ids);}
      if(name==='checkgo_edit_wishlist'){Object.assign(state.wishlist.find(w=>w.id===json.p_id),{name:json.p_name,brand:json.p_brand,brand_source:'explicit',price:json.p_price,shop:json.p_shop});return reply(null);}
      if(name==='checkgo_delete_wishlist'){state.wishlist=state.wishlist.filter(w=>!json.p_ids.includes(w.id));return reply(json.p_ids.length);}
      if(name==='checkgo_update_place'){const p=state.places.find(p=>p.id===json.p_id);Object.assign(p,{name:json.p_name,icon_key:json.p_icon_key,color:json.p_color,hidden_at:json.p_hidden?'2026-12-12T00:00:00Z':null});return reply(p);}
      if(name==='checkgo_create_place'){const p={id:++state.next,user_id:uid,name:json.p_name,place_type:json.p_place_type,icon_key:json.p_icon_key,color:json.p_color,hidden_at:null};state.places.push(p);return reply(p);}
      if(name==='checkgo_delete_place'){state.places=state.places.filter(p=>p.id!==json.p_id);return reply(null);}
      if(name==='checkgo_set_profile_photo'){state.profile.custom_avatar_path=json.p_path;return reply(null);}
      if(name==='checkgo_rename_item'){item.name=json.p_name;return reply(null);}
      if(name==='checkgo_delete_empty_inventory'){state.stock=state.stock.filter(s=>!json.p_ids.includes(s.id));return reply(null);}
      return route.fulfill({status:400,json:{message:'Unexpected RPC '+name,code:'P0001'}});
    }
    const table=url.pathname.split('/').at(-1);
    let rows={places:state.places,user_items:state.items,inventories:state.stock.map(enrichStock),purchase_order_items:state.purchases.map(enrichPurchase),purchase_orders:state.orders.map(o=>({...o,places:state.places.find(p=>p.id===o.place_id)})),stock_movements:state.movements.map(m=>({...m,places:state.places.find(p=>p.id===m.place_id)})),wishlist_items:state.wishlist.map(w=>({...w,places:state.places.find(p=>p.id===w.place_id),user_items:state.items.find(i=>i.id===w.item_id)})),categories:[{id:1,name:'식품'},{id:2,name:'생활용품'},{id:3,name:'화장품'}],profiles:[state.profile],stores:[{id:1,name:'동네 매장'}]}[table]||[];
    for(const [key,value] of url.searchParams){if(value.startsWith('eq.'))rows=rows.filter(r=>String(r[key])===value.slice(3));if(value==='is.null')rows=rows.filter(r=>r[key]==null);if(value.startsWith('in.(')){const allowed=value.slice(4,-1).split(',');rows=rows.filter(r=>allowed.includes(String(r[key])));}}
    if(table==='profiles') rows=[state.profile];
    const single=request.headers().accept?.includes('vnd.pgrst.object');return reply(single?rows[0]||null:rows);
  });
  await page.addInitScript(({user,uid})=>{
    const enc=v=>btoa(JSON.stringify(v)).replaceAll('=','').replaceAll('+','-').replaceAll('/','_');
    const token=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:uid,role:'authenticated',exp:4102444800})+'.test';
    localStorage.setItem('sb-127-auth-token',JSON.stringify({access_token:token,refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user}));
    localStorage.setItem(`checkgo:selectedPlace:${uid}`,'11');
  },{user,uid});
  page.on('pageerror',error=>state.errors.push(error.message));
  page.on('dialog',async dialog=>{state.errors.push('dialog: '+dialog.message());await dialog.dismiss();});
  page.__checkgo=state;
  await page.setViewportSize({width:390,height:844});
  await page.goto('http://127.0.0.1:5177');
  await page.getByText('What do you').waitFor();
  await page.screenshot({path:'artifacts/20261212/mobile-home.png',animations:'disabled'});
  loginSession=await page.evaluate(()=>JSON.parse(localStorage.getItem('sb-127-auth-token')));
  await page.getByRole('button',{name:'메뉴',exact:true}).click();
  await page.getByText('로그아웃',{exact:true}).filter({visible:true}).click();
  await page.getByLabel('이메일',{exact:true}).fill(user.email);
  await page.getByLabel('비밀번호',{exact:true}).fill('test-only');
  await page.getByRole('button',{name:'로그인',exact:true}).click();
  await page.getByRole('button',{name:'본가 선택'}).click();
  await page.getByText('0.5kg / 최소 1kg').click();
  await page.getByRole('button',{name:'1개 상품 등록하기'}).click();
  const panel=page.getByRole('dialog',{name:'구매 등록'});
  await panel.getByText(/기존 재고 0.5kg/).waitFor();
  check(await panel.getByLabel('수량',{exact:true}).inputValue()==='0.5','Missing shortage quantity');
  await panel.getByLabel('브랜드 (선택)',{exact:true}).fill('A');
  await panel.getByLabel('구매 단위',{exact:true}).selectOption('g');
  check(await panel.getByLabel('수량',{exact:true}).inputValue()==='500','kg to g conversion');
  await panel.getByLabel('구매 단위',{exact:true}).selectOption('팩');
  await panel.getByLabel('1팩 = 몇 kg?').fill('0.25');
  check(await panel.getByLabel('수량',{exact:true}).inputValue()==='2','pack conversion');
  await panel.getByLabel('수량',{exact:true}).fill('3');
  check(await panel.getByLabel('수량',{exact:true}).inputValue()==='3','manual quantity');
  await panel.getByLabel('수량',{exact:true}).fill('2');
  await panel.getByLabel('결제금액',{exact:true}).fill('2000');
  await page.screenshot({path:'artifacts/20261212/mobile-registration.png',animations:'disabled'});
  await panel.getByRole('button',{name:'저장',exact:true}).click();
  await panel.waitFor({state:'hidden'});
  check(state.calls.some(c=>c.name==='checkgo_record_purchase_v2'&&c.args.p_items[0].brand==='A'&&c.args.p_items[0].conversion_ratio==='0.25'),'Purchase contract not wired');
  await page.getByRole('button',{name:'위시',exact:true}).click();
  await page.getByText('총 1개',{exact:true}).waitFor();
  check(await page.getByRole('button',{name:'수량 늘리기'}).count()===0,'Wishlist quantity still present');
  check(state.wishlist.length===1&&state.wishlist[0].brand==='B','Wrong-brand wishlist removed');
  await page.screenshot({path:'artifacts/20261212/mobile-wishlist.png',animations:'disabled'});
  await page.getByRole('button',{name:'전체선택',exact:true}).click();
  await page.getByRole('button',{name:'삭제',exact:true}).click();
  await page.getByRole('button',{name:'확인',exact:true}).click();
  await page.getByText('담은 상품이 없어요').waitFor();
  await page.getByRole('button',{name:'재고',exact:true}).click();
  await page.getByRole('button',{name:'우유 상세 보기'}).click();
  await page.getByText('최근 구매 브랜드',{exact:true}).waitFor();
  await page.getByRole('button',{name:'기본 단위 변경',exact:true}).click();
  await page.getByLabel('새 기본 단위').fill('g');
  await page.getByLabel('단위 변경 환산 비율').fill('1000');
  await page.getByRole('button',{name:'환산하여 변경'}).click();
  await page.getByRole('button',{name:'사용',exact:true}).waitFor();
  await page.getByRole('button',{name:'사용',exact:true}).click();
  await page.getByLabel('사용 개수 늘리기').click();
  check(await page.getByLabel('사용 수량',{exact:true}).inputValue()==='2','Increment usage');
  await page.getByLabel('사용 개수 줄이기').click();
  check(await page.getByLabel('사용 수량',{exact:true}).inputValue()==='1','Decrement usage');
  await page.getByLabel('사용 수량',{exact:true}).fill('0.5');
  await page.getByRole('button',{name:'확인',exact:true}).click();
  await page.getByRole('dialog').filter({hasText:'사용하시겠습니까?'}).waitFor({state:'hidden'});
  check(state.calls.some(c=>c.name==='checkgo_consume_inventory_v2'&&c.args.p_quantity==='0.5'&&c.args.p_unit_version===2),'fractional consumption/unit version missing');
  await page.getByRole('button',{name:'홈',exact:true}).click();
  await page.getByRole('button',{name:/재고 부족.*전체 보기/}).click();
  await page.getByLabel('우유 선택').check();
  await page.getByRole('button',{name:'선택 상품 구매 등록'}).click();
  await panel.waitFor();
  check(await panel.getByLabel('수량',{exact:true}).inputValue()==='0.5','1000g threshold minus 999.5g');
  await panel.getByLabel('등록 닫기').click();
  await page.getByRole('button',{name:'상품 등록',exact:true}).last().click();
  check(await panel.getByLabel('수량',{exact:true}).inputValue()==='','normal purchase must start blank');
  await panel.getByLabel('등록 닫기').click();
  await page.getByRole('button',{name:'우유 제외',exact:true}).click();
  await page.getByText('부족한 품목이 없어요').waitFor();
  await page.getByRole('button',{name:'제외한 품목 · 복원'}).click();
  await page.getByRole('button',{name:'우유 복원',exact:true}).click();
  await page.getByText('제외한 품목이 없어요').waitFor();
  await page.getByLabel('부족재고 조회 장소').selectOption('');
  await page.screenshot({path:'artifacts/20261212/mobile-low-stock.png',animations:'disabled'});
  await page.getByRole('button',{name:'가계부',exact:true}).click();
  await page.getByRole('button',{name:'소비',exact:true}).click();
  await page.getByText('우유 · 0.5g 사용',{exact:true}).waitFor();
  await page.screenshot({path:'artifacts/20261212/mobile-ledger.png',animations:'disabled'});
  check(state.errors.length===0,JSON.stringify(state.errors));
  return {rpcCalls:state.calls.map(c=>c.name),errors:state.errors,quantity:state.stock[0].current_quantity,url:page.url()};
}
