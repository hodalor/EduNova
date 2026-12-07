import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';

import { eduovaApi } from '../../api/eduovaApi';
import { getApiErrorMessage } from '../../api/axiosInstance';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import PageHeader from '../shared/PageHeader';

interface TranscriptRequest {
  id: string;
  student_id: string;
  student_name: string;
  student_number: string;
  program_name: string;
  note: string;
  status: 'requested' | 'ready';
  requested_at: string;
  generated_at: string | null;
}

const formatWhen = (value?: string | null) =>
  value ? new Date(value).toLocaleString() : '—';

const TranscriptQueuePage = () => {
  const queryClient = useQueryClient();
  const requestsQuery = useQuery<TranscriptRequest[]>({
    queryKey: ['transcript-requests'],
    queryFn: eduovaApi.university.transcriptRequests,
  });
  const generateTranscript = useMutation({
    mutationFn: (id: string) => eduovaApi.university.generateTranscript(id),
    onSuccess: () => {
      toast.success('Transcript generated on the school letterhead.');
      void queryClient.invalidateQueries({ queryKey: ['transcript-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['student-transcript'] });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, 'The transcript could not be generated.'));
    },
  });
  const requests = requestsQuery.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transcript requests"
        description="Students ask here. Generate the transcript from published results, then print it on the school letterhead."
      />
      <Card title="Requests" description="A generated transcript uses the letterhead, registrar signature, and approved grades.">
        {requestsQuery.isLoading ? (
          <p className="text-sm text-slate-500">Loading requests…</p>
        ) : requests.length === 0 ? (
          <p className="text-sm text-slate-500">No student has requested a transcript yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2 font-semibold">Student</th>
                  <th className="px-3 py-2 font-semibold">Requested</th>
                  <th className="px-3 py-2 font-semibold">Note</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request: TranscriptRequest) => (
                  <tr key={request.id} className="border-b border-slate-100">
                    <td className="px-3 py-3">
                      <p className="font-semibold text-brand-navy">{request.student_name}</p>
                      <p className="text-slate-500">
                        {request.student_number}
                        {request.program_name ? ` · ${request.program_name}` : ''}
                      </p>
                    </td>
                    <td className="px-3 py-3">{formatWhen(request.requested_at)}</td>
                    <td className="px-3 py-3">{request.note || '—'}</td>
                    <td className="px-3 py-3 capitalize">{request.status}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          loading={generateTranscript.isPending && generateTranscript.variables === request.id}
                          onClick={() => generateTranscript.mutate(request.id)}
                        >
                          {request.status === 'ready' ? 'Regenerate' : 'Generate'}
                        </Button>
                        <Link
                          to={`/students/${request.student_id}#transcript`}
                          className="inline-flex h-9 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-brand-navy"
                        >
                          Print letterhead
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default TranscriptQueuePage;
