import { SignIn, SignUp } from '@clerk/react';
import { Navigate, useSearchParams } from 'react-router-dom';
import DemoButtons from '../ui/DemoButtons';
import { useSession } from '../lib/session-context';

/** Only ever return to a page on this site. */
const safeNext = (next) => (next && /^\/(?![/\\])/.test(next) ? next : null);

function AuthPage({ title, form: Form, path, other }) {
  const [params] = useSearchParams();
  const { signedIn, hasAccounts, demoRole } = useSession();
  const next = safeNext(params.get('next'));
  if (signedIn) return <Navigate to={demoRole === 'provider' ? '/dashboard' : next ?? '/bookings'} replace />;
  const keepNext = next ? `?next=${encodeURIComponent(next)}` : '';

  return (
    <div className="wrap page auth">
      <div>
        <h1>{title}</h1>
        <h2>Just looking around?</h2>
        <p>Use a demo account. It opens straight away and has bookings to try things on.</p>
        <DemoButtons next={next} />
      </div>
      {hasAccounts && <Form path={path} routing="path" {...{ [other.prop]: other.path + keepNext }} fallbackRedirectUrl={next ?? '/bookings'} />}
    </div>
  );
}

export const Login = () => <AuthPage title="Log in" form={SignIn} path="/login" other={{ prop: 'signUpUrl', path: '/signup' }} />;
export const Signup = () => <AuthPage title="Create an account" form={SignUp} path="/signup" other={{ prop: 'signInUrl', path: '/login' }} />;
