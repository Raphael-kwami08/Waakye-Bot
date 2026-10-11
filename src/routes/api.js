const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const api = require('../controllers/apiController');

// Express 4 doesn't catch errors thrown inside async handlers on its
// own — without this wrapper, one database hiccup during a dashboard
// request could crash the whole server (the WhatsApp bot included).
// This passes any error on to the safety net in server.js instead.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Logging in doesn't require a token yet, obviously.
router.post('/api/login', wrap(api.login));

// Every route below this line requires a valid login token.
router.use('/api', requireAuth);

router.get('/api/orders', wrap(api.listOrders));
router.patch('/api/orders/:id/status', wrap(api.updateOrderStatus));

router.get('/api/alerts', wrap(api.listAlerts));
router.patch('/api/alerts/:id/resolve', wrap(api.resolveAlert));

router.get('/api/menu', wrap(api.listMenu));
router.post('/api/menu', wrap(api.createMenuItem));
router.patch('/api/menu/:id', wrap(api.updateMenuItem));

router.get('/api/summary', wrap(api.dailySummary));

module.exports = router;
