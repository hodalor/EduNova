import { zodResolver } from '@hookform/resolvers/zod';
import { Mail, Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';

import { eduovaApi } from '../../api/eduovaApi';
import { getApiErrorMessage } from '../../api/axiosInstance';
import AuthLayout from '../../components/layout/AuthLayout';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { useAuthStore } from '../../store/authStore';

const loginSchema = z.object({
  identity: z.string().min(3, 'Email or phone is required'),
  password: z.string().min(8),
});

type LoginValues = z.infer<typeof loginSchema>;

const LoginPage = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setSession = useAuthStore((state) => state.setSession);
  const [needsCode, setNeedsCode] = useState(false);
  const [otp, setOtp] = useState('');
  const [recovering, setRecovering] = useState(false);
  const [recoveryToken, setRecoveryToken] = useState('');
  const [recoveryOtp, setRecoveryOtp] = useState('');
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identity: '',
      password: '',
    },
  });

  const mutation = useMutation({
    mutationFn: (values: LoginValues & { otp_code?: string }) => eduovaApi.auth.login(values),
    onSuccess: (payload) => {
      queryClient.clear();
      setSession(payload);
      toast.success('Welcome back to EDUNOVA');
      navigate(payload.user.role === 'super_admin' ? '/super-admin' : '/');
    },
    onError: (error: unknown) => {
      const code = axios.isAxiosError(error)
        ? (error.response?.data as { code?: string } | undefined)?.code
        : '';
      if (code === 'TWO_FACTOR_REQUIRED') {
        setNeedsCode(true);
        setRecovering(false);
        toast('Enter the 6-digit code from your authenticator app.');
        return;
      }
      toast.error(getApiErrorMessage(error, 'Unable to sign in.'));
    },
  });

  const requestRecovery = useMutation({
    mutationFn: () => {
      const values = getValues();
      return eduovaApi.auth.requestTwoFactorRecovery({
        identity: values.identity,
        password: values.password,
      });
    },
    onSuccess: (payload: { token?: string; message?: string; required?: boolean }) => {
      if (!payload.required) {
        setNeedsCode(false);
        setRecovering(false);
        toast.success(payload.message || 'Authenticator is already off. Sign in with your password.');
        return;
      }
      setRecovering(true);
      setRecoveryToken(payload.token || '');
      setRecoveryOtp('');
      toast.success(payload.message || 'Check your email for the recovery code.');
    },
    onError: (error: unknown) =>
      toast.error(getApiErrorMessage(error, 'Unable to start authenticator recovery.')),
  });

  const confirmRecovery = useMutation({
    mutationFn: () => {
      const values = getValues();
      return eduovaApi.auth.recoverTwoFactor({
        identity: values.identity,
        password: values.password,
        token: recoveryToken,
        otp: recoveryOtp,
      });
    },
    onSuccess: (payload: { message?: string }) => {
      setNeedsCode(false);
      setRecovering(false);
      setRecoveryToken('');
      setRecoveryOtp('');
      setOtp('');
      toast.success(payload.message || 'Authenticator is off. Sign in with your password.');
    },
    onError: (error: unknown) =>
      toast.error(getApiErrorMessage(error, 'That recovery code was not accepted.')),
  });

  return (
    <AuthLayout
      title="Sign in"
      description={
        recovering
          ? 'Enter the recovery code sent to your email to turn off the authenticator.'
          : needsCode
            ? 'Password accepted. Enter the code from Google Authenticator.'
            : 'Use your email, phone, student number, and password.'
      }
    >
      <form
        className="space-y-4"
        onSubmit={handleSubmit((values) => {
          if (recovering) {
            if (recoveryOtp.length !== 6) {
              toast.error('Enter the 6-digit recovery code from your email.');
              return;
            }
            confirmRecovery.mutate();
            return;
          }
          if (needsCode && otp.length !== 6) {
            toast.error('Enter the 6-digit authenticator code.');
            return;
          }
          mutation.mutate(needsCode ? { ...values, otp_code: otp } : values);
        })}
      >
        <Input
          label="Email, Phone, or Student Number"
          error={errors.identity?.message}
          prefix={<Mail className="h-4 w-4" />}
          {...register('identity')}
        />
        <Input
          label="Password"
          type="password"
          error={errors.password?.message}
          prefix={<Lock className="h-4 w-4" />}
          {...register('password')}
        />
        {needsCode && !recovering ? (
          <Input
            label="Authenticator code"
            inputMode="numeric"
            maxLength={6}
            value={otp}
            prefix={<ShieldCheck className="h-4 w-4" />}
            onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        ) : null}
        {recovering ? (
          <Input
            label="Email recovery code"
            inputMode="numeric"
            maxLength={6}
            value={recoveryOtp}
            prefix={<ShieldCheck className="h-4 w-4" />}
            onChange={(event) => setRecoveryOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        ) : null}
        <Button
          type="submit"
          className="w-full"
          size="lg"
          loading={mutation.isPending || confirmRecovery.isPending || isSubmitting}
        >
          {recovering ? 'Turn off authenticator' : needsCode ? 'Verify and sign in' : 'Sign In'}
        </Button>
        {needsCode ? (
          <div className="space-y-2 text-center text-sm text-slate-500">
            {recovering ? (
              <button
                type="button"
                className="font-medium text-brand-navy underline-offset-2 hover:underline"
                onClick={() => {
                  setRecovering(false);
                  setRecoveryOtp('');
                }}
              >
                Back to authenticator code
              </button>
            ) : (
              <>
                <p>Lost the phone that has your authenticator app?</p>
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  loading={requestRecovery.isPending}
                  onClick={() => requestRecovery.mutate()}
                >
                  Email me a recovery code
                </Button>
                <p className="text-xs">
                  Another institution admin can also turn authenticator off from User Access Management.
                </p>
              </>
            )}
          </div>
        ) : null}
      </form>
    </AuthLayout>
  );
};

export default LoginPage;
