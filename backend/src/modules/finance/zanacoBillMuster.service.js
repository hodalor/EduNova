const crypto = require('crypto');
const { Op } = require('sequelize');

const { models, sequelize } = require('../../config/database');
const env = require('../../config/env');
const logger = require('../../config/logger');
const { recordPayment } = require('./finance.service');

const SUCCESS_MESSAGE = 'successfully processed';
const NOT_FOUND_MESSAGE = '4 - Student or Applicant not found';

const pick = (source, ...names) => {
  const entries = Object.entries(source || {});
  for (const name of names) {
    const found = entries.find(([key]) => key.toLowerCase() === name.toLowerCase());
    if (!found || found[1] === undefined || found[1] === null) {
      continue;
    }
    const value = Array.isArray(found[1]) ? found[1][0] : found[1];
    if (String(value).trim()) {
      return String(value).trim();
    }
  }
  return '';
};

const sameSecret = (left, right) => {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  if (!a.length || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
};

const notificationKey = (secret, transactionId) => {
  const material = `${String(secret || '')}$${String(transactionId || '')}`;
  return crypto.createHash('sha1').update(material).digest('base64');
};

const xmlEscape = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const jsonResult = (status, id, message) => ({
  format: 'json',
  body: {
    status,
    id: id || '',
    RESPONSE: message,
  },
});

const xmlResult = (status, id, message) => ({
  format: 'xml',
  body: `<?xml version="1.0"?><PostTranResponse status="${xmlEscape(status)}" errorMessage="${xmlEscape(
    status
  )}"><Transaction id="${xmlEscape(id)}" status="${xmlEscape(status)}" errorMessage="${xmlEscape(
    status === 'SUCCESS' ? '' : message
  )}"></Transaction></PostTranResponse>`,
});

const clone = (value) => JSON.parse(JSON.stringify(value || {}));

const loadInstitution = async () => {
  if (!models.Institution) {
    return null;
  }
  return models.Institution.findOne({
    where: { is_active: true },
    order: [['created_at', 'ASC']],
  });
};

const personName = (user, fallback) =>
  `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || String(fallback || '').trim();

const findStudentRecord = async (query) => {
  const needle = String(query || '').trim();
  if (!needle || !models.Student) {
    return null;
  }

  const lowered = needle.toLowerCase();
  const student = await models.Student.findOne({
    where: {
      [Op.or]: [
        sequelize.where(sequelize.fn('lower', sequelize.col('student_number')), lowered),
        sequelize.where(sequelize.fn('lower', sequelize.col('admission_number')), lowered),
      ],
    },
    include: [{ model: models.User, as: 'user', attributes: ['first_name', 'last_name'], required: false }],
  });
  if (student) {
    return student;
  }

  const institution = await loadInstitution();
  const profiles = institution?.settings?.admissions?.student_profiles || [];
  const profile = profiles.find(
    (item) => String(item.id_number || '').trim().toLowerCase() === needle.toLowerCase()
  );
  if (!profile?.student_id) {
    return null;
  }

  return models.Student.findByPk(profile.student_id, {
    include: [{ model: models.User, as: 'user', attributes: ['first_name', 'last_name'], required: false }],
  });
};

const findApplicant = (settings, query) => {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) {
    return null;
  }
  return (settings?.admissions?.applications || []).find((item) =>
    [item.reference, item.id_number].some((field) => String(field || '').trim().toLowerCase() === needle)
  );
};

const suggestionForStudent = ({ student, settings, nrc }) => {
  const number = student.student_number;
  const name = personName(student.user, '');
  return {
    value: `${number} - ${name}`.trim(),
    data: number,
    student_ID: number,
    student_Name: name,
    student_NRC: nrc || '',
    Institution_ID: env.ZANACO_BILLER_ID || '',
    settings,
  };
};

const validateStudent = async (query) => {
  const needle = String(query || '').trim();
  const empty = { query: needle, suggestions: [] };
  if (!needle) {
    return empty;
  }

  try {
    const institution = await loadInstitution();
    const settings = institution?.settings || {};
    const student = await findStudentRecord(needle);
    if (student) {
      const profile = (settings.admissions?.student_profiles || []).find(
        (item) => String(item.student_id) === String(student.id)
      );
      const suggestion = suggestionForStudent({
        student,
        settings,
        nrc: profile?.id_number || '',
      });
      delete suggestion.settings;
      return { query: needle, suggestions: [suggestion] };
    }

    const applicant = findApplicant(settings, needle);
    if (!applicant) {
      return empty;
    }
    const number = applicant.reference;
    return {
      query: needle,
      suggestions: [
        {
          value: `${number} - ${applicant.full_name || ''}`.trim(),
          data: number,
          student_ID: number,
          student_Name: applicant.full_name || '',
          student_NRC: applicant.id_number || '',
          Institution_ID: env.ZANACO_BILLER_ID || '',
        },
      ],
    };
  } catch (error) {
    logger.error('Zanaco student validation failed', { message: error.message });
    return empty;
  }
};

const notificationsOf = (settings) => {
  const list = settings?.finance?.zanaco_notifications;
  return Array.isArray(list) ? list : [];
};

const alreadyProcessed = (settings, txnId, referenceNo) =>
  notificationsOf(settings).some(
    (item) =>
      (txnId && String(item.txn_id) === txnId) ||
      (referenceNo && String(item.reference_no) === referenceNo)
  );

const rememberNotification = async (institution, record) => {
  const settings = clone(institution.settings);
  settings.finance = settings.finance || {};
  settings.finance.zanaco_notifications = notificationsOf(settings);
  const exists = settings.finance.zanaco_notifications.some(
    (item) =>
      (record.txn_id && String(item.txn_id) === record.txn_id) ||
      (record.reference_no && String(item.reference_no) === record.reference_no)
  );
  if (!exists) {
    settings.finance.zanaco_notifications.push(record);
    if (settings.finance.zanaco_notifications.length > 2000) {
      settings.finance.zanaco_notifications = settings.finance.zanaco_notifications.slice(-2000);
    }
  }
  institution.set('settings', settings);
  institution.changed('settings', true);
  await institution.save();
};

const existingPayment = async (txnId, referenceNo) => {
  if (!models.Payment) {
    return null;
  }
  const refs = [txnId, referenceNo].filter(Boolean);
  if (!refs.length) {
    return null;
  }
  return models.Payment.findOne({
    where: { transaction_ref: { [Op.in]: refs } },
    paranoid: false,
  });
};

const openInvoice = async (studentId) => {
  if (!models.StudentInvoice) {
    return null;
  }
  const invoices = await models.StudentInvoice.findAll({
    where: { student_id: studentId },
    order: [['created_at', 'ASC']],
  });
  return invoices.find((item) => Number(item.balance || 0) > 0) || null;
};

const addStudentCredit = async (institution, studentId, amount, record) => {
  const settings = clone(institution.settings);
  settings.finance = settings.finance || {};
  settings.finance.student_credits = Array.isArray(settings.finance.student_credits)
    ? settings.finance.student_credits
    : [];
  const index = settings.finance.student_credits.findIndex(
    (item) => String(item.student_id) === String(studentId)
  );
  const current = index >= 0 ? Number(settings.finance.student_credits[index].amount || 0) : 0;
  const nextAmount = current + Number(amount || 0);
  if (index >= 0) {
    settings.finance.student_credits[index].amount = nextAmount;
  } else {
    settings.finance.student_credits.push({ student_id: studentId, amount: nextAmount });
  }
  settings.finance.zanaco_notifications = notificationsOf(settings);
  settings.finance.zanaco_notifications.push(record);
  institution.set('settings', settings);
  institution.changed('settings', true);
  await institution.save();
};

const holdApplicantPayment = async (institution, applicant, record) => {
  const settings = clone(institution.settings);
  settings.admissions = settings.admissions || {};
  settings.admissions.applications = Array.isArray(settings.admissions.applications)
    ? settings.admissions.applications
    : [];
  const index = settings.admissions.applications.findIndex(
    (item) => String(item.reference) === String(applicant.reference)
  );
  if (index >= 0) {
    const payments = Array.isArray(settings.admissions.applications[index].zanaco_payments)
      ? settings.admissions.applications[index].zanaco_payments
      : [];
    settings.admissions.applications[index].zanaco_payments = payments.concat(record);
  }
  settings.finance = settings.finance || {};
  settings.finance.zanaco_notifications = notificationsOf(settings);
  settings.finance.zanaco_notifications.push(record);
  institution.set('settings', settings);
  institution.changed('settings', true);
  await institution.save();
};

const parseAmount = (value) => {
  const amount = Number(String(value || '').replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : NaN;
};

const parsePaidAt = (value) => {
  const parsed = new Date(String(value || '').replace(' ', 'T'));
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
};

const isXmlRequest = (query) =>
  Boolean(pick(query, 'RequestId', 'StudentID', 'TranID', 'Key'));

const readJsonNotice = (source) => ({
  consumerNo: pick(source, 'consumerNo', 'consumer_no', 'studentId', 'StudentID'),
  billerId: pick(source, 'billerId', 'biller_id', 'Institution_ID'),
  amount: pick(source, 'amount', 'Amount'),
  password: pick(source, 'password', 'Password'),
  referenceNo: pick(source, 'refrenceNo', 'referenceNo', 'reference_no', 'RequestId'),
  userName: pick(source, 'userName', 'username', 'Username'),
  txnDate: pick(source, 'txnDate', 'txn_date', 'Date'),
  txnId: pick(source, 'txnId', 'txnid', 'TranID'),
  consumerName: pick(source, 'consumerName', 'consumer_name', 'Name'),
});

const readXmlNotice = (source) => ({
  requestId: pick(source, 'RequestId'),
  amount: pick(source, 'Amount'),
  tranId: pick(source, 'TranID'),
  key: pick(source, 'Key').replace(/ /g, '+'),
  date: pick(source, 'Date'),
  name: pick(source, 'Name'),
  studentId: pick(source, 'StudentID'),
});

const notifyPayment = async ({ body, query, ip }) => {
  const xml = isXmlRequest(query) || isXmlRequest(body);
  const reply = xml ? xmlResult : jsonResult;

  try {
    if (xml) {
      const notice = readXmlNotice({ ...body, ...query });
      const txnId = notice.tranId || notice.requestId;
      if (!env.ZANACO_XML_KEY) {
        return reply('ERROR', txnId, '2 - Bill muster key is not configured');
      }
      const expected = notificationKey(env.ZANACO_XML_KEY, notice.tranId || notice.requestId);
      const direct = crypto
        .createHash('sha1')
        .update(`${env.ZANACO_XML_KEY}${notice.tranId || notice.requestId}`)
        .digest('base64');
      if (!sameSecret(notice.key, expected) && !sameSecret(notice.key, direct)) {
        return reply('ERROR', txnId, '2 - Invalid security key');
      }
      return await postNotice({
        reply,
        txnId,
        referenceNo: notice.requestId || txnId,
        consumerNo: notice.studentId,
        consumerName: notice.name,
        amount: notice.amount,
        txnDate: notice.date,
        ip,
      });
    }

    const notice = readJsonNotice({ ...query, ...body });
    const txnId = notice.txnId || notice.referenceNo;
    if (!env.ZANACO_USERNAME || !env.ZANACO_PASSWORD) {
      return reply('ERROR', txnId, '1 - Bill muster credentials are not configured');
    }
    if (!sameSecret(notice.userName, env.ZANACO_USERNAME) || !sameSecret(notice.password, env.ZANACO_PASSWORD)) {
      return reply('ERROR', txnId, '1 - Invalid username or password');
    }
    if (env.ZANACO_BILLER_ID && notice.billerId !== env.ZANACO_BILLER_ID) {
      return reply('ERROR', txnId, '6 - Unknown biller');
    }
    return await postNotice({
      reply,
      txnId,
      referenceNo: notice.referenceNo || txnId,
      consumerNo: notice.consumerNo,
      consumerName: notice.consumerName,
      amount: notice.amount,
      txnDate: notice.txnDate,
      ip,
    });
  } catch (error) {
    logger.error('Zanaco bill muster notification failed', { message: error.message });
    return reply('ERROR', '', '5 - Unable to process notification right now');
  }
};

const postNotice = async ({ reply, txnId, referenceNo, consumerNo, consumerName, amount, txnDate, ip }) => {
  const id = txnId || referenceNo;
  if (!id) {
    return reply('ERROR', '', '3 - Transaction reference is required');
  }
  const paid = parseAmount(amount);
  if (!Number.isFinite(paid) || paid <= 0) {
    return reply('ERROR', id, '3 - Amount is required');
  }
  if (!consumerNo) {
    return reply('ERROR', id, NOT_FOUND_MESSAGE);
  }

  const institution = await loadInstitution();
  if (!institution) {
    return reply('ERROR', id, '5 - Unable to process notification right now');
  }

  const settings = institution.settings || {};
  if (alreadyProcessed(settings, txnId, referenceNo)) {
    return reply('SUCCESS', id, SUCCESS_MESSAGE);
  }
  const priorPayment = await existingPayment(txnId, referenceNo);
  if (priorPayment) {
    await rememberNotification(institution, {
      txn_id: txnId || id,
      reference_no: referenceNo || id,
      amount: paid,
      payment_id: priorPayment.id,
      processed_at: new Date().toISOString(),
      duplicate: true,
    });
    return reply('SUCCESS', id, SUCCESS_MESSAGE);
  }

  const student = await findStudentRecord(consumerNo);
  const record = {
    txn_id: txnId || id,
    reference_no: referenceNo || id,
    consumer_no: consumerNo,
    consumer_name: consumerName || '',
    amount: paid,
    processed_at: new Date().toISOString(),
  };

  if (!student) {
    const applicant = findApplicant(settings, consumerNo);
    if (!applicant) {
      return reply('ERROR', id, NOT_FOUND_MESSAGE);
    }
    await holdApplicantPayment(institution, applicant, { ...record, applicant_reference: applicant.reference });
    return reply('SUCCESS', id, SUCCESS_MESSAGE);
  }

  const invoice = await openInvoice(student.id);
  if (!invoice) {
    await addStudentCredit(institution, student.id, paid, { ...record, student_id: student.id, credited: true });
    return reply('SUCCESS', id, SUCCESS_MESSAGE);
  }

  try {
    const result = await recordPayment({
      institutionId: institution.id,
      userId: null,
      payload: {
        invoice_id: invoice.id,
        amount: paid,
        payment_method: 'bank',
        transaction_ref: id,
        paid_at: parsePaidAt(txnDate),
        notes: [
          'Zanaco Bill Muster',
          referenceNo && referenceNo !== id ? `Reference: ${referenceNo}` : null,
          consumerName ? `Payer: ${consumerName}` : null,
        ]
          .filter(Boolean)
          .join(' | '),
      },
      ip,
    });
    const fresh = await loadInstitution();
    await rememberNotification(fresh || institution, {
      ...record,
      student_id: student.id,
      payment_id: result.payment?.id || null,
      receipt_number: result.payment?.receipt_number || null,
    });
    return reply('SUCCESS', id, SUCCESS_MESSAGE);
  } catch (error) {
    const detail = `${error?.message || ''} ${error?.parent?.detail || ''}`;
    if (/transaction_ref/i.test(detail)) {
      return reply('SUCCESS', id, SUCCESS_MESSAGE);
    }
    logger.error('Zanaco payment post failed', { message: error.message, txnId: id });
    return reply('ERROR', id, '5 - Unable to process notification right now');
  }
};

module.exports = {
  notificationKey,
  validateStudent,
  notifyPayment,
};
