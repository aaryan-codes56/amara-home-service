import { useState } from 'react';

// Web3Forms access keys are made to be public: they can only send mail to the owner.
const ACCESS_KEY = import.meta.env.VITE_WEB3FORMS_KEY ?? 'ff0f3486-14d4-4f6d-b233-ffb398a4973b';

export default function Contact() {
  const [status, setStatus] = useState('idle');

  const submit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    body.append('access_key', ACCESS_KEY);
    body.append('subject', 'Message from Amara');
    setStatus('sending');
    try {
      const response = await fetch('https://api.web3forms.com/submit', { method: 'POST', body });
      const result = await response.json();
      if (!result.success) throw new Error(result.message);
      form.reset();
      setStatus('sent');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <form className="wrap page form" onSubmit={submit}>
      <h1>Contact</h1>
      <p>Questions about the project, or something not working? Send a message.</p>
      <label>Name <input name="name" autoComplete="name" required maxLength={80} /></label>
      <label>Email <input name="email" type="email" autoComplete="email" required /></label>
      <label>Message <textarea name="message" rows="5" required maxLength={2000} /></label>
      {/* Hidden from people. Web3Forms drops messages where a bot has ticked it. */}
      <input type="checkbox" name="botcheck" className="sr-only" tabIndex={-1} aria-hidden="true" />
      <button className="button" disabled={status === 'sending'}>{status === 'sending' ? 'Sending message…' : 'Send message'}</button>
      <p role="status">
        {status === 'sent' && 'Message sent.'}
        {status === 'failed' && 'The message was not sent. Your text is still here, so try again in a minute.'}
      </p>
    </form>
  );
}
