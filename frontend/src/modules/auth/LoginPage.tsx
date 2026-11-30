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
  const {
    register,
    handleSubmit,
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
      toast.success('Welcome back to EDUOVA');
      navigate(payload.user.role === 'super_admin' ? '/super-admin' : '/');
    },
    onError: (error: unknown) => {
      const code = axios.isAxiosError(error)
        ? (error.response?.data as { code?: string } | undefined)?.code
        : '';
      if (code === 'TWO_FACTOR_REQUIRED') {
        setNeedsCode(true);
        toast('Enter the 6-digit code from your authenticator app.');
        return;
      }
      toast.error(getApiErrorMessage(error, 'Unable to sign in.'));
    },
  });

  return (
    <AuthLayout
      title="Sign in"
      description={
        needsCode
          ? 'Password accepted. Enter the code from Google Authenticator.'
          : 'Use your email, phone, student number, and password.'
      }
    >
      <form
        className="space-y-4"
        onSubmit={handleSubmit((values) => {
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
        {needsCode ? (
          <Input
            label="Authenticator code"
            inputMode="numeric"
            maxLength={6}
            value={otp}
            prefix={<ShieldCheck className="h-4 w-4" />}
            onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        ) : null}
        <Button type="submit" className="w-full" size="lg" loading={mutation.isPending || isSubmitting}>
          {needsCode ? 'Verify and sign in' : 'Sign In'}
        </Button>
      </form>
    </AuthLayout>
  );
};

export default LoginPage;
