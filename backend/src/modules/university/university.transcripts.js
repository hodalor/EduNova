const crypto = require('crypto');

const { models } = require('../../config/database');
const {
  ensureUniversitySettings,
  loadInstitution,
  saveSettings,
  buildResults,
  studentRows,
} = require('./university.service');

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

const resolveStudent = async (user) => {
  if (!models.Student || !user?.id) {
    return null;
  }
  return models.Student.findOne({
    where: { user_id: user.id },
    include: [{ model: models.User, as: 'user', required: false }],
  });
};

const publicRequest = (row) => ({
  id: row.id,
  student_id: row.student_id,
  student_name: row.student_name,
  student_number: row.student_number,
  program_name: row.program_name || '',
  note: row.note || '',
  status: row.status,
  requested_at: row.requested_at,
  generated_at: row.generated_at || null,
});

const listTranscriptRequests = async ({ user }) => {
  const institution = await loadInstitution();
  const settings = ensureUniversitySettings(institution.settings);
  let rows = settings.tertiary.transcript_requests;
  if (user?.role === 'student') {
    const student = await resolveStudent(user);
    rows = rows.filter((item) => item.student_id === (student?.id || ''));
  }
  return rows
    .slice()
    .sort((left, right) => String(right.requested_at).localeCompare(String(left.requested_at)))
    .map(publicRequest);
};

const requestTranscript = async ({ user, payload }) => {
  if (user?.role !== 'student') {
    throw Object.assign(new Error('Only a student can request a transcript.'), { statusCode: 403 });
  }
  const student = await resolveStudent(user);
  if (!student) {
    throw Object.assign(new Error('Your student record was not found.'), { statusCode: 404 });
  }

  const institution = await loadInstitution();
  const settings = ensureUniversitySettings(institution.settings);
  const open = settings.tertiary.transcript_requests.find(
    (item) => item.student_id === student.id && item.status === 'requested'
  );
  if (open) {
    return publicRequest(open);
  }

  const profile = studentRows(settings).find((item) => item.student_id === student.id);
  const request = {
    id: crypto.randomUUID(),
    student_id: student.id,
    student_name:
      `${student.user?.first_name || ''} ${student.user?.last_name || ''}`.trim() ||
      profile?.name ||
      'Student',
    student_number: student.student_number || '',
    program_name: profile?.program_name || '',
    note: String(payload?.note || '').trim().slice(0, 500),
    status: 'requested',
    requested_at: new Date().toISOString(),
    requested_by: user.id,
    generated_at: null,
    generated_by: null,
  };
  settings.tertiary.transcript_requests.unshift(request);
  await saveSettings(institution, settings);
  return publicRequest(request);
};

const creditHoursFor = (settings, course) => {
  const offering = (settings.academics.offerings || []).find(
    (item) =>
      String(item.code || '').toUpperCase() === String(course.course_code || '').toUpperCase() &&
      (!course.period_id || !item.period_id || item.period_id === course.period_id)
  );
  const hours = Number(offering?.credit_hours || offering?.credits || 0);
  return Number.isFinite(hours) && hours > 0 ? hours : 0;
};

const generateTranscript = async ({ user, requestId }) => {
  const institution = await loadInstitution();
  const settings = ensureUniversitySettings(institution.settings);
  const index = settings.tertiary.transcript_requests.findIndex((item) => item.id === requestId);
  if (index < 0) {
    throw Object.assign(new Error('Transcript request not found.'), { statusCode: 404 });
  }

  const request = settings.tertiary.transcript_requests[index];
  const records = (settings.academics.assessment_records || []).filter(
    (item) => item.student_id === request.student_id && item.approved !== false
  );
  const computed = buildResults(settings, records);
  const summary = (computed.summary || []).filter((item) => item.student_id === request.student_id);
  let runningPoints = 0;
  let runningHours = 0;
  const semesters = [];

  summary.forEach((semester) => {
    const courses = (semester.courses || [])
      .filter((course) => course.grade !== 'Pending' && course.gp !== null && course.gp !== undefined)
      .map((course) => {
        const creditHours = creditHoursFor(settings, course);
        const weight = creditHours || 1;
        return {
          code: course.course_code,
          name: course.course_name,
          credit_hours: creditHours,
          score: course.score,
          grade: course.grade,
          gp: course.gp,
          tgp: round(Number(course.gp) * weight),
        };
      });
    if (!courses.length) {
      return;
    }
    const semesterWeight = courses.reduce((sum, course) => sum + (course.credit_hours || 1), 0);
    const semesterPoints = courses.reduce((sum, course) => sum + Number(course.tgp || 0), 0);
    runningPoints += semesterPoints;
    runningHours += semesterWeight;
    semesters.push({
      id: `${request.student_id}:${semester.period_id || semester.period_name}`,
      student_id: request.student_id,
      semester: semester.period_name,
      period_name: semester.period_name,
      courses,
      credit_hours: round(courses.reduce((sum, course) => sum + Number(course.credit_hours || 0), 0)),
      gpa: semesterWeight ? round(semesterPoints / semesterWeight) : 0,
      cgpa: runningHours ? round(runningPoints / runningHours) : 0,
      issued_on: new Date().toISOString(),
      generated_at: new Date().toISOString(),
    });
  });

  if (!semesters.length) {
    throw Object.assign(
      new Error(
        'This student has no published results yet. Approve the semester results before issuing the transcript.'
      ),
      { statusCode: 400 }
    );
  }

  settings.tertiary.transcripts = (settings.tertiary.transcripts || []).filter(
    (item) => item.student_id !== request.student_id
  );
  settings.tertiary.transcripts.push(...semesters);
  settings.tertiary.transcript_requests[index] = {
    ...request,
    status: 'ready',
    generated_at: new Date().toISOString(),
    generated_by: user?.id || null,
  };
  await saveSettings(institution, settings);
  return publicRequest(settings.tertiary.transcript_requests[index]);
};

module.exports = {
  listTranscriptRequests,
  requestTranscript,
  generateTranscript,
};
