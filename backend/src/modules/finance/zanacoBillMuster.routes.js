const express = require('express');

const { notifyPayment, validateStudent } = require('./zanacoBillMuster.service');

const router = express.Router();

router.get('/checkstudent', async (req, res) => {
  const payload = await validateStudent(req.query.query);
  res.status(200).json(payload);
});

router.all('/zanaco/bill-muster', async (req, res) => {
  const result = await notifyPayment({
    body: req.body,
    query: req.query,
    ip: req.ip,
  });
  if (result.format === 'xml') {
    res.status(200).type('application/xml').send(result.body);
    return;
  }
  res.status(200).json(result.body);
});

module.exports = router;
