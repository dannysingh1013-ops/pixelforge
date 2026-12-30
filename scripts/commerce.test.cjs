// Run in isolation with node --test scripts/commerce.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const lib=require('../api/_lib');

test('Account billing, usage and support delivery with simulated providers',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec(fs.readFileSync('scripts/commerce.sql','utf8'));
  await db.exec(fs.readFileSync('scripts/commerce.sql','utf8'));
  let user=null,sub,amount=29900,created=0;
  const pool={async query(sql,args){
    const r=await db.query(sql,args);
    return {rows:r.rows,rowCount:r.rows.length};
  }};
  Object.assign(lib,{getPool:()=>pool,getSession:async()=>user,isConfigured:()=>true});
  const id=require.resolve('razorpay');
  require(id);
  require.cache[id].exports=class {
    plans={fetch:async id=>({id,item:{amount,currency:'INR'},period:'monthly',interval:1})};
    invoices={all:async ({subscription_id})=>({items:[
      {subscription_id:'sub_wrong',payment_id:'pay_other',status:'paid',amount_paid:29900,currency:'INR'},
      {subscription_id,payment_id:'pay_test',status:'paid',amount_paid:amount,currency:'INR'}
    ]})};
    subscriptions={
      create:async data=>{
        created++;
        sub={...data,id:'sub_123',short_url:'https://rzp.io/rzp/sample',status:'created'};
        return sub;
      },
      fetch:async()=>sub,
      cancel:async(id,end)=>{assert.equal(id,sub.id);assert.equal(end,true)}
    };
  };
  const press=require('../api/pixelpress');
  const contact=require('../api/contact');
  async function call(handler,body,origin='https://test.invalid') {
    const req={headers:{host:'test.invalid',origin,'content-type':'application/json'},method:body?'POST':'GET',body,socket:{remoteAddress:'127.0.0.1'}};
    const res={setHeader(){},end(v){this.data=JSON.parse(v)}};
    await handler(req,res);
    return [res.statusCode,res.data];
  }
  const post=action=>call(press,{action,period:'monthly'});
  Object.assign(process.env,{PRESS_MODE:'live',PRESS_LIVE_APPROVED:'no',PRESS_KEY_ID:'rzp_live_fixture',PRESS_KEY_SECRET:'fixture',PRESS_MONTHLY_PLAN:'plan_1',PRESS_ANNUAL_PLAN:'plan_2'});
  assert.equal((await call(press))[1].enabled,false);
  Object.assign(process.env,{PRESS_MODE:'test',PRESS_KEY_ID:'rzp_test_fixture'});
  assert.equal((await post('subscribe'))[0],401);
  user={sub:'alpha'};
  assert.equal((await call(press,{action:'subscribe'},'https://other.invalid'))[0],403);
  amount=999;
  assert.equal((await post('subscribe'))[0],409);
  amount=29900;
  assert.equal((await post('subscribe'))[1].checkout,sub.short_url);
  await post('subscribe');
  assert.equal(created,1);
  assert.equal((await post('consume'))[0],403);
  assert.equal((await post('receipt'))[1].payment,undefined);
  Object.assign(sub,{current_start:1,current_end:4102444800,paid_count:1,status:'active'});
  assert.equal((await post('receipt'))[1].payment,'pay_test');
  amount=1;
  assert.equal((await post('receipt'))[1].payment,undefined);
  amount=29900;
  user={sub:'beta'};
  assert.equal((await post('receipt'))[0],409);
  assert.equal((await post('consume'))[0],409);
  user={sub:'alpha'};
  assert.equal((await post('consume'))[1].used,1);
  await db.exec('UPDATE press_usage SET used=4999');
  const outcomes=await Promise.all([post('consume'),post('consume')]);
  assert.deepEqual(outcomes.map(r=>r[0]).sort(),[200,429]);
  assert.equal((await db.query('SELECT * FROM press_first_use')).rows.length,1);
  assert.equal((await post('cancel'))[1].cancelling,true);
  sub.status='cancelled';
  assert.equal((await post('consume'))[0],409);
  Object.assign(process.env,{DATABASE_URL:'fixture',RESEND_API_KEY:'fixture',SUPPORT_FROM:'mail@example.org',SUPPORT_TO:'help@example.org'});
  let deliveries=0;
  global.fetch=async(url,opts)=>{
    assert.equal(url,'https://api.resend.com/emails');
    assert.deepEqual(JSON.parse(opts.body).to,['help@example.org']);
    deliveries++;
    return {ok:true,json:async()=>({id:'sample'})};
  };
  const payload={name:'Test',message:'Hello',email:'visitor@example.org'};
  assert.equal((await call(contact,{...payload,botcheck:'on'}))[0],400);
  for(let i=0;i<5;i++) assert.equal((await call(contact,payload))[0],200);
  assert.equal((await call(contact,payload))[0],429);
  assert.equal(deliveries,5);
});
