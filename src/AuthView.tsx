import { useState } from 'react';
import { supabase } from './supabaseClient';

export default function AuthView() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password
        });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password
        });
        if (error) throw error;
        if (!data.session) {
          setError('Đăng ký thành công! Vui lòng kiểm tra email của bạn để xác nhận (hoặc đăng nhập nếu bạn đã tắt tính năng xác nhận email trong Supabase).');
        }
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-on-surface font-sans selection:bg-primary-container flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface border border-surface-variant rounded-2xl p-6 sm:p-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 opacity-50 text-6xl">✨</div>
        <h1 className="text-2xl font-bold text-on-surface mb-2">{isLogin ? 'Welcome back' : 'Create an account'}</h1>
        <p className="text-on-surface-variant text-sm mb-6">
          {isLogin ? 'Enter your details to access your wealth dashboard.' : 'Sign up to start tracking your assets.'}
        </p>

        {error && (
          <div className="bg-error/10 text-error p-3 rounded-lg text-sm mb-4 border border-error/20">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-on-surface-variant px-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-black border border-surface-variant text-on-surface p-3 rounded-xl focus:border-primary focus:outline-none transition-colors"
              placeholder="you@domain.com"
              required
            />
          </div>
          
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-on-surface-variant px-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-black border border-surface-variant text-on-surface p-3 rounded-xl focus:border-primary focus:outline-none transition-colors"
              placeholder="••••••••"
              required
              minLength={6}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary text-black font-semibold p-3.5 rounded-xl hover:bg-primary/90 transition-colors mt-2 flex items-center justify-center disabled:opacity-50"
          >
            {loading ? 'Processing...' : (isLogin ? 'Sign In' : 'Sign Up')}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => {
              setIsLogin(!isLogin);
              setError('');
            }}
            className="text-primary hover:underline text-sm font-medium"
          >
            {isLogin ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
          </button>
        </div>
      </div>
    </div>
  );
}
