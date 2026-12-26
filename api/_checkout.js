const Razorpay = require('razorpay');
const crypto = require('node:crypto');
const { getSession, json } = require('./_lib');
const { getRates } = require('./currency');

function checkout(action) {
  return async (req, res) => {
    const fail = (status, message) => json(res, status, {message});
    if (req.method !== 'POST') return fail(405, 'POST required.');
    if (!req.headers['content-type']?.startsWith('application/json')) return fail(400, 'Expected JSON.');
    try {
      const user = req.localTestUser || await getSession(req);
      if (!user) return fail(401, 'Please sign in again.');
      const key_id = process.env.RAZORPAY_KEY_ID;
      const key_secret = process.env.RAZORPAY_KEY_SECRET;
      if (!key_id?.startsWith('rzp_test_') || !key_secret) return fail(503, 'Razorpay test checkout is not configured.');
      const client = new Razorpay({key_id, key_secret});
      const owner = crypto.createHash('sha256').update(String(user.sub)).digest('hex');
      return await action({client, owner, key_id, key_secret, body: req.body || {}, res, fail});
    } catch (error) {
      if (error.statusCode === 401) return fail(401, 'Razorpay rejected the test credentials.');
      return fail(500, 'Unable to confirm the order with Razorpay. Please try again.');
    }
  };
}

exports.create = checkout(async ({body, client, owner, key_id, res, fail}) => {
  const { checkoutPrice } = await import('../demo-catalog.js');
  const cents = checkoutPrice(body);
  if (!Number.isSafeInteger(cents) || cents <= 0) return fail(400, 'Invalid plan or billing period.');
  const rate = (await getRates())?.rates.INR;
  if (!rate) return fail(503, 'Exchange rate unavailable. Try again shortly.');
  const amount = Math.round(cents * rate);
  if (!Number.isSafeInteger(amount) || amount < 100) return fail(400, 'Minimum payment is ₹1.');
  const order = await client.orders.create({
    amount, currency: 'INR', receipt: crypto.randomUUID(),
    notes: {owner, plan:body.chosen, period:body.chosen === 'Pack' ? 'once' : body.period, units:String(body.images)}
  });
  return json(res, 200, {key_id, order_id:order.id, amount, currency:'INR'});
});

exports.verify = checkout(async ({body, client, owner, key_secret, res, fail}) => {
  const {razorpay_order_id:id, razorpay_payment_id:paymentId, razorpay_signature:signature} = body;
  if (![id,paymentId,signature].every(v => typeof v === 'string') ||
      !/^order_[a-zA-Z0-9]+$/.test(id) || !/^pay_[a-zA-Z0-9]+$/.test(paymentId) ||
      !/^[a-f0-9]{64}$/i.test(signature)) return fail(400, 'Invalid payment details.');
  const expected = crypto.createHmac('sha256', key_secret).update(id + '|' + paymentId).digest();
  if (!crypto.timingSafeEqual(expected, Buffer.from(signature,'hex'))) return fail(400, 'Invalid payment signature.');
  const [order, payment] = await Promise.all([client.orders.fetch(id),client.payments.fetch(paymentId)]);
  if (order.id !== id || order.notes?.owner !== owner || payment.order_id !== id ||
      payment.id !== paymentId || payment.currency !== order.currency || payment.amount !== order.amount)
    return fail(400, 'Order details do not match.');
  if (payment.status !== 'captured' || order.status !== 'paid') return fail(409, 'Awaiting payment capture. Check again shortly.');
  return json(res, 200, {success:true, paymentId, orderId:id, amount:payment.amount,
    plan:order.notes.plan, method:payment.method, created:payment.created_at});
});
