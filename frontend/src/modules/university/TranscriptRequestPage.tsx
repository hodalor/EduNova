import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';

import { eduovaApi } from '../../api/eduovaApi';
import { getApiErrorMessage } from '../../api/axiosInstance';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import PageHeader from '../shared/PageHeader';
import { Letterhead, PrintableSheet, type SchoolLetterhead } from './printable';

interface TranscriptRequest {
  id: string;
  student_id: string;
  status: 'requested' | 'ready';
  note: string;
  requested_at: string;
  generated_at: string | null;
}

interface TranscriptCourse {
  code?: string;
  name?: string;
  credit_hours?: number;
  score?: number;
  grade?: string;
  gp?: number;
}

interface TranscriptSemester {
  semester?: string;
  period_name?: string;
  gpa?: number;
  courses?: TranscriptCourse[];
}

interface TranscriptDocument {
  transcript_title?: string;
  branding?: {
    institution_name?: string;
    tagline?: string;
    logo_url?: string;
    address_line_1?: string;
    phone_primary?: string;
    email?: string;
  };
  student?: { name?: string; student_number?: string; program_name?: string };
  semesters?: TranscriptSemester[];
  cgpa?: number;
  final_classification?: string;
  verification_code?: string;
}

const formatWhen = (value?: string | null) =>
  value ? new Date(value).toLocaleString() : '';

const TranscriptRequestPage = () => {
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const requestsQuery = useQuery<TranscriptRequest[]>({
    queryKey: ['transcript-requests', 'mine'],
    queryFn: eduovaApi.university.transcriptRequests,
  });
  const latest = requestsQuery.data?.[0];
  const transcriptQuery = useQuery<TranscriptDocument>({
    queryKey: ['student-transcript', latest?.student_id],
    queryFn: () => eduovaApi.tertiary.transcript(latest?.student_id || ''),
    enabled: latest?.status === 'ready' && Boolean(latest.student_id),
  });
  const requestTranscript = useMutation({
    mutationFn: () => eduovaApi.university.requestTranscript({ note }),
    onSuccess: () => {
      toast.success('Transcript request sent to the registrar.');
      setNote('');
      void queryClient.invalidateQueries({ queryKey: ['transcript-requests', 'mine'] });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, 'The transcript request could not be sent.'));
    },
  });

  const school: SchoolLetterhead = {
    name: transcriptQuery.data?.branding?.institution_name || 'School',
    tagline: transcriptQuery.data?.branding?.tagline,
    logo_url: transcriptQuery.data?.branding?.logo_url,
    address: transcriptQuery.data?.branding?.address_line_1,
    phone: transcriptQuery.data?.branding?.phone_primary,
    email: transcriptQuery.data?.branding?.email,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transcript"
        description="Ask the school to prepare your academic transcript. The registrar prints it on the school letterhead."
      />
      <Card title="Request a transcript" description="One open request is kept at a time.">
        {latest?.status === 'requested' ? (
          <p className="text-sm text-slate-600">
            Your request from {formatWhen(latest.requested_at)} is waiting for the registrar.
            {latest.note ? ` Note: ${latest.note}` : ''}
          </p>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              requestTranscript.mutate();
            }}
          >
            <label className="block space-y-2">
              <span className="text-sm font-semibold text-slate-700">Note for the registrar</span>
              <textarea
                className="min-h-[7rem] w-full rounded-2xl border border-slate-200 px-3 py-3 text-sm"
                value={note}
                maxLength={500}
                placeholder="For example: I need a copy for an application."
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <Button type="submit" loading={requestTranscript.isPending}>
              Request transcript
            </Button>
          </form>
        )}
      </Card>
      {latest?.status === 'ready' && transcriptQuery.data ? (
        <PrintableSheet>
          <Letterhead school={school} />
          <div className="mt-6 space-y-4">
            <p className="text-center text-sm font-semibold uppercase tracking-[0.16em]">
              {transcriptQuery.data.transcript_title || 'Official Academic Transcript'}
            </p>
            <p className="text-sm">
              {transcriptQuery.data.student?.name} · {transcriptQuery.data.student?.student_number}
              {transcriptQuery.data.student?.program_name
                ? ` · ${transcriptQuery.data.student.program_name}`
                : ''}
            </p>
            {(transcriptQuery.data.semesters || []).map((semester: TranscriptSemester, index: number) => (
              <div key={`${semester.period_name || semester.semester || index}`}>
                <p className="font-semibold">{semester.semester || semester.period_name}</p>
                <table className="mt-2 w-full text-sm">
                  <tbody>
                    {(semester.courses || []).map((course: TranscriptCourse) => (
                      <tr key={`${course.code}-${course.name}`} className="border-b border-slate-100">
                        <td className="py-2">
                          {course.code} {course.name}
                        </td>
                        <td className="py-2 text-right">
                          {course.grade} · {course.score}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            <p className="text-sm font-semibold">
              Cumulative GPA {Number(transcriptQuery.data.cgpa || 0).toFixed(2)}
              {transcriptQuery.data.final_classification
                ? ` · ${transcriptQuery.data.final_classification}`
                : ''}
            </p>
            {transcriptQuery.data.verification_code ? (
              <p className="text-xs text-slate-500">
                Verification code {transcriptQuery.data.verification_code}
              </p>
            ) : null}
          </div>
        </PrintableSheet>
      ) : null}
    </div>
  );
};

export default TranscriptRequestPage;
