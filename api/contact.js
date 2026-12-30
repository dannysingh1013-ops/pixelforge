const {createHmac,randomUUID} = require('node:crypto');
const {json,getPool} = require('./_lib');

module.exports = async function contact(req,res) {
  const send = (code,message) => json(res,code,{message});
  const {RESEND_API_KEY:key,SUPPORT_FROM:from,SUPPORT_TO:to} = process.env;
  const enabled = !!(key && from && to && process.env.DATABASE_URL);
  if (req.method === 'GET') return json(res,200,{enabled});
  if (req.method !== 'POST') return send(405,'POST required.');
  if (!enabled) return send(503,'Email delivery is offline.');
  if (!req.headers['content-type']?.startsWith('application/json') ||
      req.headers['sec-fetch-site'] === 'cross-site') return send(403,'Use the support form.');
  const {name,email,message,botcheck} = req.body || {};
  if (botcheck || ![name,email,message].every(v=>typeof v==='string' && v.trim()) ||
      name.length>100 || email.length>254 || message.length>5000 ||
      /[\r\n]/.test(name) || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))
    return send(400,'Check the name, email and message.');
  try {
    const db=getPool();
    const ip=req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress;
    const hour=Math.floor(Date.now()/3600000);
    const bucket=createHmac('sha256',key).update(hour+':'+ip).digest('hex');
    await db.query("DELETE FROM support_limits WHERE created_at < NOW() - interval '2 hours'");
    const result=await db.query(`INSERT INTO support_limits(bucket,hits) VALUES($1,1)
      ON CONFLICT(bucket) DO UPDATE SET hits=support_limits.hits+1
      WHERE support_limits.hits<5 RETURNING hits`,[bucket]);
    if (!result.rowCount) return send(429,'Too many messages. Please try later.');
    const response=await fetch('https://api.resend.com/emails',{
      method:'POST',signal:AbortSignal.timeout(8000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':randomUUID()},
      body:JSON.stringify({from,to:[to],reply_to:email,subject:'PixelForge support request',
        text:name+' <'+email+'>\n\n'+message})
    });
    if(response.ok && (await response.json()).id) return send(200,'Message accepted for delivery.');
  } catch { /* Never log personal information or provider responses. */ }
  return send(502,'Delivery could not be confirmed. Please email support directly.');
};
