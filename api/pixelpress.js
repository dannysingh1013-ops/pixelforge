// PixelPress INR recurring plans. Never reuse Desktop one-time order credentials.
const Razorpay = require('razorpay');
const {json,getSession,getPool,isConfigured} = require('./_lib');
const {createHash,randomUUID} = require('node:crypto');
const prices={monthly:29900,annual:249900};
const limit=5000;

module.exports=async function pixelpress(req,res) {
  const send=(code,data)=>json(res,code,data);
  const fail=(code,message)=>send(code,{message});
  const env=process.env;
  const mode=env.PRESS_MODE;
  const plans={monthly:env.PRESS_MONTHLY_PLAN,annual:env.PRESS_ANNUAL_PLAN};
  const key_id=env.PRESS_KEY_ID, key_secret=env.PRESS_KEY_SECRET;
  const enabled=['test','live'].includes(mode) && key_id?.startsWith('rzp_'+mode+'_') &&
    key_secret && isConfigured() && Object.values(plans).every(v=>/^plan_[a-zA-Z0-9]+$/.test(v)) &&
    plans.monthly!==plans.annual && (mode==='test'||env.PRESS_LIVE_APPROVED==='yes');
  if (!enabled) return send(200,{enabled:false});
  if (!['GET','POST'].includes(req.method)) return fail(405,'Unsupported method.');
  if (req.method==='POST' && (!req.headers['content-type']?.startsWith('application/json') ||
      req.headers['sec-fetch-site']==='cross-site' || req.headers.origin!=='https://'+req.headers.host))
    return fail(403,'Use the PixelPress page.');
  const action=req.method==='GET'?'status':req.body?.action;
  if(action==='subscribe' && env.PRESS_PAUSE_SIGNUPS==='yes') return fail(503,'New subscriptions are temporarily paused.');
  if (!['status','subscribe','cancel','consume','receipt'].includes(action)) return fail(400,'Unknown action.');
  try {
    const user=await getSession(req);
    if (!user) return action==='status'?send(200,{enabled:true,mode,signedIn:false}):fail(401,'Sign in again.');
    const account=mode+':'+createHash('sha256').update(user.sub).digest('hex');
    const db=getPool();
    const client=new Razorpay({key_id,key_secret});
    const base={enabled:true,mode,signedIn:true,limit};
    let row=(await db.query('SELECT * FROM press_accounts WHERE account=$1',[account])).rows[0];
    if(action==='subscribe' && !row){
      const period=req.body.period;
      if(!Object.hasOwn(prices,period)) return fail(400,'Invalid billing period.');
      const plan=await client.plans.fetch(plans[period]);
      if(plan.id!==plans[period] || plan.item.currency!=='INR' || plan.item.amount!==prices[period] ||
          plan.period!==(period==='annual'?'yearly':'monthly') || plan.interval!==1)
        return fail(409,'The billing plan does not match the displayed price.');
      // Reserve first. Ambiguous provider failures stay locked for reconciliation.
      const lock='pending_'+randomUUID();
      const claim=await db.query(`INSERT INTO press_accounts(account,subscription,plan,period)
        VALUES($1,$2,$3,$4) ON CONFLICT(account) DO NOTHING RETURNING account`,[account,lock,plan.id,period]);
      if(!claim.rowCount) return fail(409,'Refresh your existing subscription.');
      const created=await client.subscriptions.create({plan_id:plan.id,total_count:period==='annual'?5:60,
        quantity:1,customer_notify:0,expire_by:Math.floor(Date.now()/1000)+86400,notes:{account,request:lock}});
      if(!/^sub_[a-zA-Z0-9]+$/.test(created.id)) throw Error('invalid response');
      row=(await db.query('UPDATE press_accounts SET subscription=$1 WHERE account=$2 AND subscription=$3 RETURNING *',
        [created.id,account,lock])).rows[0];
      if(!row) throw Error('missing reservation');
    }
    if(!row) return action==='status'?send(200,base):fail(409,'No subscription found.');
    if(row.subscription.startsWith('pending_')) return fail(409,'Subscription pending. Refresh before trying again or contact support.');
    const sub=await client.subscriptions.fetch(row.subscription);
    if(sub.id!==row.subscription || sub.plan_id!==row.plan || sub.notes?.account!==account)
      return fail(409,'Subscription could not be matched to this account.');
    const now=Date.now()/1000;
    const current=sub.current_start<=now && sub.current_end>now && sub.paid_count>0;
    const active=current && ['active','completed'].includes(sub.status);
    if(['expired','cancelled'].includes(sub.status) || (sub.status==='completed' && !current)){
      await db.query('DELETE FROM press_accounts WHERE account=$1 AND subscription=$2',[account,row.subscription]);
      return action==='status'?send(200,base):fail(409,'Subscription has ended.');
    }
    if(action==='cancel' && !row.cancel_requested){
      await client.subscriptions.cancel(sub.id,active);
      await db.query('UPDATE press_accounts SET cancel_requested=true WHERE account=$1 AND subscription=$2',[account,sub.id]);
      row.cancel_requested=true;
    }
    const month="date_trunc('month',now() AT TIME ZONE 'UTC')::date";
    let used=0;
    if(action==='consume'){
      if(!active) return fail(403,'An active subscription is required.');
      const result=await db.query(`WITH charged AS (
        INSERT INTO press_usage(account,month,used) VALUES($1,${month},1)
        ON CONFLICT(account,month) DO UPDATE SET used=press_usage.used+1
        WHERE press_usage.used<$2 RETURNING used
      ), recorded AS (
        INSERT INTO press_first_use(subscription) SELECT $3 FROM charged ON CONFLICT DO NOTHING
      ) SELECT used FROM charged`,[account,limit,sub.id]);
      if(!result.rowCount) return fail(429,'Monthly allowance reached.');
      used=result.rows[0].used;
    } else if(active) {
      used=(await db.query(`SELECT used FROM press_usage WHERE account=$1 AND month=${month}`,[account])).rows[0]?.used||0;
    }
    // Only return receipts belonging to this account's verified subscription.
    if(action==='receipt'){
      if(!active) return send(200,{...base,active:false,status:sub.status});
      const {items}=await client.invoices.all({subscription_id:sub.id,count:10});
      const paid=items.find(i=>i.subscription_id===sub.id && i.status==='paid' &&
        i.currency==='INR' && i.amount_paid===prices[row.period] && /^pay_[a-zA-Z0-9]+$/.test(i.payment_id));
      return send(200,{...base,active,period:row.period,subscription:sub.id,ends:sub.current_end,
        payment:paid?.payment_id,amount:paid?.amount_paid});
    }
    const checkout=sub.status==='created' && !row.cancel_requested && sub.short_url;
    if(checkout && !/^https:\/\/(rzp\.io|rzp\.io\.in|razorpay\.com)\//.test(checkout)) throw Error('Unexpected checkout URL');
    return send(200,{...base,active,used,period:row.period,status:sub.status,
      subscription:sub.id,key:checkout?key_id:undefined,ends:sub.current_end,cancelling:row.cancel_requested,checkout:checkout||null});
  }catch{
    return fail(503,'Billing is unavailable. Refresh your status or contact support before retrying.');
  }
};
