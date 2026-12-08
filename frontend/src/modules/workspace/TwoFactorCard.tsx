import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';

import { eduovaApi } from '../../api/eduovaApi';
import { getApiErrorMessage } from '../../api/axiosInstance';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';

interface SetupPayload {
  secret: string;
  qr_code: string;
}

const TwoFactorCard = () => {
  const queryClient = useQueryClient();
  const statusQuery = useQuery<{ enabled: boolean }>({
    queryKey: ['two-factor-status'],
    queryFn: eduovaApi.auth.twoFactorStatus,
  });
  const [setup, setSetup] = useState<SetupPayload | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const enabled = Boolean(statusQuery.data?.enabled);

  const startSetup = useMutation({
    mutationFn: eduovaApi.auth.twoFactorSetup,
    onSuccess: (payload: SetupPayload) => {
      setSetup(payload);
      setCode('');
      toast.success('Scan the code with Google Authenticator, then enter the 6-digit code.');
    },
    onError: (error: unknown) => toast.error(getApiErrorMessage(error, 'Unable to start authenticator setup.')),
  });
  const confirmSetup = useMutation({
    mutationFn: () => eduovaApi.auth.twoFactorVerify(code),
    onSuccess: async () => {
      setSetup(null);
      setCode('');
      await queryClient.invalidateQueries({ queryKey: ['two-factor-status'] });
      toast.success('Two-step verification is on. The next sign-in will ask for an authenticator code.');
    },
    onError: (error: unknown) => toast.error(getApiErrorMessage(error, 'That code was not accepted.')),
  });
  const disable = useMutation({
    mutationFn: () => eduovaApi.auth.twoFactorDisable({ password, code }),
    onSuccess: async () => {
      setPassword('');
      setCode('');
      await queryClient.invalidateQueries({ queryKey: ['two-factor-status'] });
      toast.success('Two-step verification is off.');
    },
    onError: (error: unknown) => toast.error(getApiErrorMessage(error, 'Unable to turn off two-step verification.')),
  });

  return (
    <Card
      title="Two-step verification"
      description="Turn this on to require a Google Authenticator code after the password. Microsoft Authenticator and Authy use the same code."
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {enabled
            ? 'Authenticator sign-in is on for this account. If you lose the phone, use Email me a recovery code on the sign-in page, or ask another institution admin to turn it off under User Access Management.'
            : 'Authenticator sign-in is off. Password alone can sign in.'}
        </p>
        {!enabled && !setup ? (
          <Button onClick={() => startSetup.mutate()} loading={startSetup.isPending}>
            Turn on authenticator
          </Button>
        ) : null}
        {setup ? (
          <div className="space-y-4">
            <img src={setup.qr_code} alt="Authenticator setup code" className="h-44 w-44 rounded-2xl border border-slate-200" />
            <p className="text-sm text-slate-600">
              In Google Authenticator, choose scan a QR code. If the camera cannot scan it, add an account manually and enter this key.
            </p>
            <p className="break-all rounded-2xl bg-slate-50 px-4 py-3 font-mono text-sm text-slate-800">{setup.secret}</p>
            <Input
              label="6-digit code"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            />
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => confirmSetup.mutate()} loading={confirmSetup.isPending} disabled={code.length !== 6}>
                Confirm and turn on
              </Button>
              <Button variant="secondary" onClick={() => setSetup(null)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
        {enabled ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Input label="Current password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
            <Input
              label="Authenticator code"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            />
            <Button
              variant="secondary"
              onClick={() => disable.mutate()}
              loading={disable.isPending}
              disabled={!password || code.length !== 6}
            >
              Turn off
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
};

export default TwoFactorCard;
